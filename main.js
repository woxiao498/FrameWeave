'use strict'
const {app,BrowserWindow,Menu,ipcMain,dialog,shell,session}=require('electron')
const fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url'),{randomUUID}=require('node:crypto')
const media=require('./engine/media'),vision=require('./engine/vision'),edit=require('./engine/edit')
const {revise}=require('./engine/revise')
const data=path.join(__dirname,'data'),demo=path.join(__dirname,'demo'),projectFile=path.join(data,'workspace.json')
fs.mkdirSync(data,{recursive:true})
app.setPath('userData',data)
app.setPath('sessionData',path.join(data,'session'))
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-component-update')
let win,db,sources=[],job,exported,closing=false
const current=()=>db.projects.find(x=>x.id===db.active)
const example=()=>JSON.parse(fs.readFileSync(path.join(demo,'project.json'),'utf8'))
const fileURL=p=>pathToFileURL(p).href
function store(){
  const temp=projectFile+'.tmp'
  fs.writeFileSync(temp,JSON.stringify(db))
  fs.renameSync(temp,projectFile)
}
function dir(id){
  if(id==='demo')return demo
  if(!/^[\da-f-]{36}$/.test(id))throw Error('无效的素材号')
  return path.join(data,'media',id)
}
function refresh(){
  sources=current().ids.map(id=>{
    try{
      const s=media.readIndex(dir(id))
      s.id=id
      if(id==='demo')s.path=path.join(demo,'远方.mp4')
      s.url=fileURL(s.proxy?path.join(dir(id),'preview.mp4'):s.path)
      s.missing=!media.valid(s)||(s.proxy&&!fs.existsSync(path.join(dir(id),'preview.mp4')))
      return s
    }catch{return {id,name:'索引不可用',missing:true,frames:[]}}
  })
  return state()
}
function state(){
  return {project:current(),projects:db.projects.map(({id,title})=>({id,title})),
    sources:sources.map(s=>({id:s.id,name:s.name,duration:s.duration,url:s.url,audio:s.audio,missing:s.missing,
      width:s.width,height:s.height,frames:s.frames.map(({t,lo,hi},i)=>({t,lo,hi,thumb:fileURL(path.join(dir(s.id),i+'.jpg'))}))}))}
}
function activeSources(){
  for(let s of sources)if(!s.missing&&!media.valid(s))s.missing=true
  return sources.filter(s=>!s.missing)
}
function forget(id){
  if(id==='demo'||db.projects.some(x=>x.ids.includes(id)))return
  fs.rmSync(dir(id),{recursive:true,force:true,maxRetries:2})
}
function handler(name,fn){
  ipcMain.handle('fw:'+name,async(ev,p)=>{
    try{
      if(!win||ev.senderFrame!==win.webContents.mainFrame)throw Error('窗口不可用')
      if(job&&!['stop','window','save'].includes(name))throw Error('请等待当前操作结束')
      return {ok:true,value:await fn(p)}
    }catch(e){return {ok:false,message:e.message}}
  })
}
function progress(percent,message){
  if(!win.isDestroyed())win.webContents.send('progress',{percent,message})
}
async function task(fn){
  job=new AbortController()
  try{return await fn(job.signal)}
  finally{job=null;if(closing)win.close()}
}
handler('stop',()=>job?.abort())
handler('window',op=>{
  if(op==='close')win.close()
  if(op==='min')win.minimize()
  if(op==='max')win.isMaximized()?win.unmaximize():win.maximize()
})
handler('open',()=>refresh())
handler('save',p=>{
  if(p.id!==db.active)throw Error('项目已切换，旧副本未覆盖')
  if(!Array.isArray(p.clips)||p.clips.length>24)throw Error('每条时间线最多 24 镜')
  const {title,prompt,seconds,clips,vertical,mute}=p
  Object.assign(current(),{title,prompt,seconds,clips,vertical,mute})
  store()
})
handler('create',name=>{
  const id=randomUUID()
  db.projects.unshift({id,title:name.trim().slice(0,45)||'新项目',prompt:'',ids:[],clips:[],seconds:3,vertical:false})
  db.active=id;store();return refresh()
})
handler('load',id=>{
  if(!db.projects.some(p=>p.id===id))throw Error('项目不存在')
  db.active=id;store();return refresh()
})
handler('reset',()=>{
  if(db.active!=='demo')throw Error('请先切换到示例项目')
  const ids=current().ids
  db.projects[db.projects.indexOf(current())]=example()
  store();ids.forEach(forget);return refresh()
})
handler('remove',()=>{
  const target=current()
  if(target.id==='demo')throw Error('示例项目可以还原')
  db.projects=db.projects.filter(p=>p!==target);db.active=db.projects[0].id
  store();target.ids.forEach(forget);return refresh()
})
handler('detach',id=>{
  const p=current()
  if(!p.ids.includes(id))return state()
  p.ids=p.ids.filter(v=>v!==id);p.clips=p.clips.filter(v=>v.id!==id)
  store();forget(id);return refresh()
})
handler('choose',async paths=>{
  if(!paths){
    const r=await dialog.showOpenDialog(win,{title:'导入视频',properties:['openFile','multiSelections'],filters:[{name:'视频',extensions:media.exts}]})
    if(r.canceled)return null
    paths=r.filePaths
  }
  if(!paths?.length)return null
  return task(async signal=>{
    let added=0,errors=[]
    for(let [i,file] of paths.entries()){
      if(signal.aborted)break
      const name=path.basename(file)
      if(!path.isAbsolute(file)||file.startsWith('\\\\')||!media.exts.includes(path.extname(file).slice(1).toLowerCase())){
        errors.push(name+' 不是支持的本地视频');continue
      }
      if(sources.some(x=>x.path===file&&media.valid(x))){errors.push(name+' 已在素材库中');continue}
      const id=randomUUID()
      try{
        progress(i/paths.length,'正在打开 '+name)
        const item=await media.index(file,dir(id),signal,(f,text)=>progress((i+f)/paths.length,(i+1)+' / '+paths.length+'　'+text))
        item.id=id;media.saveIndex(dir(id),item)
        current().ids.push(id);store();sources.push(item);added++
      }catch(e){
        forget(id)
        if(!signal.aborted)errors.push(name+'　'+e.message)
      }
    }
    return {...refresh(),added,errors,aborted:signal.aborted}
  })
})
handler('plan',({prompt,seconds})=>task(async signal=>{
  const phrases=edit.parse(prompt,seconds),assets=activeSources()
  if(!assets.length)throw Error('请先导入可用的视频')
  const queries=[]
  for(const [i,s] of phrases.entries()){
    progress(i/phrases.length,'为「'+s.label+'」找镜头')
    queries.push(await vision.sentence(s.label))
    if(signal.aborted)throw Error('已取消')
  }
  return edit.plan(assets,phrases,queries)
}))
handler('revise',input=>task(async signal=>{
  const assets=activeSources()
  return revise(current().clips,input,async(label,duration)=>{
    if(signal.aborted)throw Error('已取消')
    const vec=await vision.sentence(label)
    return edit.plan(assets,[{label,duration}],[vec])[0]
  },current().seconds)
}))
handler('variants',async ({label,duration})=>{
  if(!label.trim())throw Error('请输入画面描述')
  return edit.rank(activeSources(),await vision.sentence(label.trim()),duration).slice(0,18)
})
handler('export',async opts=>{
  const base=path.resolve(__dirname,'../导出')
  fs.mkdirSync(base,{recursive:true})
  const title=current().title.replace(/[<>:"/\\|?*\x00-\x1F]/g,'_').slice(0,48)
  const date=new Date().toISOString().replace(/[:.]/g,'-').replace('T','_')
  const result=await dialog.showSaveDialog(win,{title:'导出成片（请选择新文件名）',defaultPath:path.join(base,title+'_'+date.slice(0,19)+'.mp4'),filters:[{name:'MP4 视频',extensions:['mp4']}]})
  if(result.canceled)return null
  const dest=result.filePath
  if(path.extname(dest).toLowerCase()!=='.mp4')throw Error('请使用 .mp4 扩展名')
  return task(async signal=>{
    const info=await media.render(sources,current().clips,opts,dest,signal,progress)
    exported=dest;return {dest,...info}
  })
})
handler('reveal',()=>{if(exported)shell.showItemInFolder(exported)})
async function start(){
  Menu.setApplicationMenu(null)
  db=fs.existsSync(projectFile)?JSON.parse(fs.readFileSync(projectFile,'utf8')):{projects:[example()],active:'demo'}
  session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_,callback)=>callback({cancel:true}))
  win=new BrowserWindow({width:1450,height:938,minWidth:1000,minHeight:640,frame:false,show:false,
    title:'镜织 · FrameWeave',backgroundColor:'#101113',icon:path.join(__dirname,'ui/logo.png'),
    webPreferences:{preload:path.join(__dirname,'preload.js'),nodeIntegration:false,contextIsolation:true,sandbox:true,backgroundThrottling:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',ev=>ev.preventDefault())
  win.on('close',e=>{if(job){e.preventDefault();closing=true;job.abort()}})
  win.once('ready-to-show',()=>win.show())
  await win.loadFile(path.join(__dirname,'ui/index.html'))
}
if(!app.requestSingleInstanceLock())app.quit()
else{
  app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}})
  app.on('window-all-closed',()=>app.quit())
  app.whenReady().then(start).catch(e=>{dialog.showErrorBox('镜织无法启动',e.message);app.quit()})
}
