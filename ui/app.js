'use strict'
const $=id=>document.getElementById(id)
const {format,round,cap}=Edit
const esc=s=>String(s??'').replace(/[&"'<>]/g,x=>({'&':'&amp;','>':'&gt;','<':'&lt;','"':'&quot;',"'":'&#39;'}[x]))
const icon=(name,cls='')=>'<svg class="'+cls+'" viewBox="0 0 24 24" aria-hidden="true">'+icons[name]+'</svg>'
for(const i of document.querySelectorAll('[data-i]'))i.innerHTML=icon(i.dataset.i)
for(const action of ['close','min','max'])$(action).onclick=()=>fw.window(action)
const num=i=>String(i+1).padStart(2,'0')
const src=c=>sources.find(s=>s.id===c?.id)
const length=()=>p.clips.reduce((a,c)=>a+c.duration,0)
const offset=i=>p.clips.slice(0,i).reduce((a,c)=>a+c.duration,0)
const snap=()=>structuredClone({clips:p.clips,prompt:p.prompt,seconds:p.seconds,selected,vertical:p.vertical})
const modal=$('modal')
let p,sources,projects,selected=0,player=$('v1'),standby=$('v2'),at=0,playing=false,loop=false,finished=false
let historyBack=[],historyNext=[],dragFrom=-1,toastTimer,saveCount=0,taskActive=false,changeId=0
let writing=Promise.resolve()
function toast(s,ms=3300){
  $('toast').textContent=s;$('toast').hidden=false
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,ms)
}
function save(){
  const stamp=++saveCount,copy=structuredClone(p)
  $('saved').textContent='保存中'
  writing=writing.catch(()=>{}).then(()=>fw.save(copy)).then(()=>{
    if(saveCount===stamp)$('saved').innerHTML=icon('check')+'已保存'
  },e=>{$('saved').textContent='保存失败';toast(e.message);throw e})
  writing.catch(()=>{})
  return writing
}
function present(title,html,wide=false,locked=false){
  if(modal.open)hide()
  $('toast').hidden=true
  modal.classList.toggle('wide',wide)
  modal.innerHTML='<div class="modalHead"><b>'+esc(title)+'</b>'+(locked?'':'<button class="icon" data-close title="关闭">'+icon('x')+'</button>')+'</div>'+html
  modal.querySelectorAll('[data-close]').forEach(el=>el.onclick=hide)
  modal.oncancel=e=>{e.preventDefault();if(!locked)hide()}
  modal.showModal()
}
function hide(){
  if(!modal.open)return
  const v=$('trimVideo')
  if(v){v.pause();v.removeAttribute('src');v.load()}
  modal.close();modal.replaceChildren()
}
function footer(text='确定'){
  return '<div class="modalFoot"><button class="outline" data-close>取消</button><button class="primary" id="ok">'+esc(text)+'</button></div>'
}
function message(title,detail){
  present(title,'<p>'+esc(detail)+'</p><div class="modalFoot"><button class="outline" data-close>知道了</button></div>')
}
function confirmAction(title,text,yes,fn){
  present(title,'<p>'+esc(text)+'</p>'+footer(yes))
  $('ok').onclick=()=>{hide();fn()}
}
function report(e){
  if(e.message==='已取消'){toast('操作已取消');return}
  message('这一步没有完成',e.message||String(e))
}
window.addEventListener('unhandledrejection',ev=>{ev.preventDefault();report(ev.reason)})
fw.events(({percent,message})=>{
  if(!$('percent'))return
  $('progressText').textContent=message
  $('percent').textContent=Math.floor(percent*100)+'%'
  $('bar').style.width=cap(percent*100,0,100)+'%'
})
async function busy(title,run){
  if(taskActive)return
  pause();taskActive=true
  present(title,'<div class="flex"><span id="progressText">准备中…</span><div class="spacer"></div><span id="percent"></span></div><div id="meter"><div id="bar" style="width:0"></div></div><div class="modalFoot"><button class="outline" id="cancelJob">取消</button></div>',false,true)
  $('cancelJob').onclick=()=>{fw.stop();$('cancelJob').disabled=true;$('cancelJob').textContent='取消中…'}
  try{await writing;return await run()}
  finally{taskActive=false;hide()}
}
function accept(data){
  pause()
  p=data.project;projects=data.projects;sources=data.sources
  historyBack=[];historyNext=[];selected=0
  $('projectTitle').textContent=p.title
  $('demoTag').hidden=p.id!=='demo'
  $('saved').innerHTML=icon('check')+'已保存'
  $('count').textContent=sources.length
  $('zoom').value=1
  $('shots').scrollTop=0
  tab(true);paint()
  if(sources.some(x=>x.missing))toast('有原片已移动或修改。请在素材库移除旧索引，重新导入视频。',6500)
}
function tab(board){
  $('director').classList.toggle('active',board)
  $('library').classList.toggle('active',!board)
  $('board').hidden=!board;$('assets').hidden=board
}
$('director').onclick=()=>tab(true)
$('library').onclick=()=>tab(false)
function showProjects(){
  pause()
  present('我的项目','<div class="projects">'+projects.map((a,i)=>'<button class="projectItem '+(a.id===p.id?'selected':'')+'" data-item="'+i+'">'+icon('film')+'<span class="truncate">'+esc(a.title)+(a.id==='demo'?'　·　示例':'')+'</span>'+(a.id===p.id?icon('check'):'')+'</button>').join('')+'</div><div class="line"></div><div class="flex"><button id="rename">'+icon('pencil')+'重命名</button><button class="danger" id="deleteProject">'+(p.id==='demo'?'还原示例':'删除项目')+'</button><div class="spacer"></div><button id="create" class="primary">'+icon('plus')+'新建项目</button></div>')
  for(let b of modal.querySelectorAll('[data-item]'))b.onclick=async()=>{await writing;const data=await fw.load(projects[b.dataset.item].id);hide();accept(data)}
  $('create').onclick=()=>nameDialog(true)
  $('rename').onclick=()=>nameDialog(false)
  $('deleteProject').onclick=()=>{
    const demo=p.id==='demo'
    confirmAction(demo?'还原示例？':'删除这个项目？','会移除这个项目的修改和本地素材索引，保留原视频和已导出的成片。',demo?'还原':'删除',async()=>{
      await writing;accept(await (demo?fw.reset():fw.remove()))
    })
  }
}
function nameDialog(create,files){
  present(create?'新建项目':'重命名项目','<div class="field"><input id="name" type="text" aria-label="项目名称" maxlength="45" value="'+(create?'未命名项目':esc(p.title))+'"></div>'+footer(create?'创建项目':'保存'))
  $('name').select()
  $('name').onkeydown=e=>{if(!e.isComposing&&e.key==='Enter')$('ok').click()}
  $('ok').onclick=async()=>{
    const name=$('name').value.trim()
    if(!name){$('name').focus();return}
    hide();await writing
    if(create){
      accept(await fw.create(name))
      if(files)await importFiles(files,true)
    }else{
      p.title=name;projects.find(x=>x.id===p.id).title=name;$('projectTitle').textContent=name;save()
    }
  }
}
$('projects').onclick=showProjects
async function importFiles(files,ready=false){
  pause()
  if(!ready&&p.id==='demo'&&p.ids.length===1&&p.ids[0]==='demo'){
    present('用自己的素材剪一条','<p>新建项目会把你的素材与示例分开。也可以将视频直接加入「'+esc(p.title)+'」。</p><div class="modalFoot"><button class="outline" id="mix">加入当前项目</button><button class="primary" id="own">新建项目并导入</button></div>')
    $('mix').onclick=()=>{hide();importFiles(files,true)}
    $('own').onclick=async()=>{hide();await writing;accept(await fw.create('我的短片 '+projects.length));importFiles(files,true)}
    return
  }
  const data=await busy('分析本地视频',()=>files?fw.drop(files):fw.choose())
  if(!data)return
  if(data.added){
    accept(data)
    if(p.clips.length)tab(false)
    else $('prompt').focus()
    toast('已导入 '+data.added+' 条视频，可以开始写分镜了')
  }
  if(data.errors.length)message('已导入 '+data.added+' 条视频',data.errors.join('\n'))
  else if(data.aborted)toast('已取消，保留已完成分析的 '+data.added+' 条视频')
}
$('import').onclick=$('browse').onclick=()=>importFiles()
window.addEventListener('dragover',e=>{
  e.preventDefault()
  if(e.dataTransfer.types.includes('Files')&&!modal.open)$('cover').hidden=false
})
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('cover').hidden=true})
window.addEventListener('drop',e=>{
  e.preventDefault();$('cover').hidden=true
  if(!modal.open&&e.dataTransfer.files.length)importFiles(Array.from(e.dataTransfer.files))
})
function assets(){
  $('sources').innerHTML=sources.map((s,i)=>'<div class="asset">'+(s.frames.length?'<img class="thumb" src="'+esc(s.frames[0].thumb)+'">':'')+'<div class="shottext"><b title="'+esc(s.name)+'">'+esc(s.name)+'</b><small>'+(s.missing?'原片不可用':s.width+'×'+s.height+' · '+format(s.duration))+'</small></div><button class="icon" data-detach="'+i+'" title="移除素材">'+icon('x')+'</button></div>').join('')+'<div class="placeholder">只在本机提取画面特征。<br>请保留原视频，导出时会用到它。</div>'
  for(let b of $('sources').querySelectorAll('button'))b.onclick=()=>{
    const s=sources[b.dataset.detach]
    pause()
    confirmAction('移除「'+s.name+'」？','同时移除时间线里引用它的镜头。原视频会保留，这一步无法撤销。','移除',async()=>{await writing;accept(await fw.detach(s.id));tab(false)})
  }
}
function remember(){
  historyBack.push(snap())
  if(historyBack.length>50)historyBack.shift()
  historyNext=[]
}
function commit(index=selected,sync=true){
  if(sync)p.prompt=p.clips.map(c=>c.label+(Math.abs(c.duration-p.seconds)>.02?' '+Number(c.duration.toFixed(2))+'秒':'')).join('，')
  selected=cap(index,0,Math.max(0,p.clips.length-1))
  paint();save()
}
function rewind(back){
  let from=back?historyBack:historyNext,to=back?historyNext:historyBack
  if(from.length===0)return
  to.push(snap())
  const {selected:i,...props}=from.pop()
  Object.assign(p,props);commit(i,false)
}
$('undo').onclick=()=>rewind(true)
$('redo').onclick=()=>rewind(false)
$('seconds').innerHTML=[1,1.5,2,2.5,3,4,5,6,8,10].map(t=>'<option value="'+t+'">'+t+' 秒 / 镜</option>').join('')
$('seconds').onchange=()=>{p.seconds=+$('seconds').value;save()}
$('prompt').oninput=()=>{p.prompt=$('prompt').value;save()}
$('generate').onclick=async()=>{
  if(!sources.length){importFiles();return}
  try{Edit.parse(p.prompt,p.seconds)}catch(e){toast(e.message);$('prompt').focus();return}
  const clips=await busy('AI 正在选镜',()=>fw.plan({prompt:p.prompt,seconds:p.seconds}))
  if(!clips)return
  remember();p.clips=clips;commit(0,false)
  const uncertain=clips.filter(c=>c.check).length
  toast(uncertain?'有 '+uncertain+' 个镜头待确认，点右侧替换按钮查看其他画面':'粗剪已生成，按空格播放')
}
function bindDrag(node,i){
  node.draggable=true
  node.ondragstart=e=>{pause();dragFrom=i;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i))}
  node.ondragover=e=>{if(dragFrom>=0&&dragFrom!==i){e.preventDefault();node.classList.add('dragover')}}
  node.ondragleave=()=>node.classList.remove('dragover')
  node.ondrop=e=>{
    if(dragFrom<0)return
    e.preventDefault();node.classList.remove('dragover')
    move(dragFrom,i);dragFrom=-1
  }
  node.ondragend=()=>{dragFrom=-1;document.querySelectorAll('.dragover').forEach(x=>x.classList.remove('dragover'))}
}
function move(from,to){
  if(from===to||to<0||to>=p.clips.length)return
  remember();p.clips.splice(to,0,p.clips.splice(from,1)[0]);commit(to)
}
function shotList(){
  $('shots').innerHTML=''
  $('shotCount').textContent=p.clips.length
  p.clips.forEach((c,i)=>{
    const s=src(c),f=s?.frames[c.frame]
    const node=document.createElement('div')
    node.className='row';node.title=(s?.name||'')+'　拖动排序，双击修剪'
    node.innerHTML='<span class="idx">'+num(i)+'</span>'+(f?'<img draggable="false" class="thumb" src="'+esc(f.thumb)+'">':'')+
      '<div class="shottext"><div class="shotname">'+esc(c.label)+'</div><div class="sourcetime">'+
      (s?.missing?'原片不可用':format(c.start)+' – '+format(c.start+c.duration))+(c.check?'<span class="warn">待确认</span>':'')+'</div></div><button class="icon" aria-label="替换第'+(i+1)+'镜" title="替换镜头">'+icon('arrow-left-right')+'</button>'
    node.onclick=()=>seek(i)
    node.ondblclick=()=>trimDialog(i)
    node.querySelector('button').onclick=e=>{e.stopPropagation();seek(i);variants(i)}
    bindDrag(node,i);$('shots').append(node)
  })
  if(!p.clips.length)$('shots').innerHTML='<div class="placeholder">用逗号或换行分镜<br>每句描述会对应一段原片</div>'
}
function timeline(){
  const total=length(),zoom=+$('zoom').value
  $('track').style.width=100*zoom+'%'
  $('zoomOut').disabled=zoom<=1;$('zoomIn').disabled=zoom>=5
  $('strip').innerHTML='';$('ruler').innerHTML=''
  $('needle').hidden=!total
  if(!total)return
  const width=$('track').clientWidth
  const major=[.2,.5,1,2,3,5,10,15,20,30,60,120,180].find(t=>width*t/total>=77)||180
  for(let k=0;k*major/5<total-.001;k++){
    let t=k*major/5
    const label=k%5===0 && (total-t)*width/total>92
    const div=document.createElement('div')
    div.className='tick'+(label?' major':'')
    div.style.left=t*100/total+'%'
    if(label)div.innerHTML='<span>'+format(t).replace(/\.0$/,'')+'</span>'
    $('ruler').append(div)
  }
  $('ruler').insertAdjacentHTML('beforeend','<div class="tick major" style="right:0"><span>'+format(total).replace(/\.0$/,'')+'</span></div>')
  p.clips.forEach((c,i)=>{
    const node=document.createElement('div'),s=src(c)
    node.className='segment'+(selected===i?' selected':'');node.style.width=c.duration*100/total+'%'
    node.title=c.label+' · '+Number(c.duration.toFixed(2))+' 秒　拖动排序'
    const count=cap(Math.round(width*c.duration/total/Math.max(40,$('strip').clientHeight*1.4)),1,35)
    let reel=''
    if(s?.frames.length)for(let j=0;j<count;j++){
      let t=c.start+(j+.5)*c.duration/count
      let f=s.frames.reduce((a,b)=>Math.abs(a.t-t)<Math.abs(b.t-t)?a:b)
      if(f.t<c.start-.5||f.t>=c.start+c.duration)f=s.frames[c.frame]||f
      reel+='<img draggable="false" src="'+esc(f.thumb)+'">'
    }
    node.innerHTML='<div class="reel">'+reel+'</div><div class="caption"><span>'+num(i)+'</span><span class="truncate">'+esc(c.label)+'</span></div>'
    node.onclick=e=>seek(i,cap((e.clientX-node.getBoundingClientRect().left)/node.clientWidth,0,.999)*c.duration)
    node.ondblclick=()=>trimDialog(i)
    bindDrag(node,i);$('strip').append(node)
  })
  updateTime()
}
$('zoom').oninput=timeline
$('zoomIn').onclick=()=>{$('zoom').value=+$('zoom').value+.5;timeline()}
$('zoomOut').onclick=()=>{$('zoom').value=+$('zoom').value-.5;timeline()}
new ResizeObserver(()=>{if(p)timeline()}).observe($('trackScroll'))
$('ruler').onpointerdown=e=>{
  $('ruler').setPointerCapture(e.pointerId)
  const scrub=ev=>{
    const rect=$('ruler').getBoundingClientRect()
    const where=cap((ev.clientX-rect.left)/rect.width,0,.99999)*length()
    const i=p.clips.findIndex((_,n)=>offset(n+1)>where)
    if(i!==-1)seek(i,where-offset(i))
  }
  scrub(e);$('ruler').onpointermove=scrub
  $('ruler').onlostpointercapture=()=>$('ruler').onpointermove=null
}
function paint(){
  pause()
  $('prompt').value=p.prompt;$('seconds').value=p.seconds
  $('duration').textContent=format(length())
  $('timelineInfo').textContent=p.clips.length+' 镜　·　'+Number(length().toFixed(2))+' 秒'
  for(let id of ['play','back','next','remove','trim','swap','export','loop','fullscreen','revise'])$(id).disabled=!p.clips.length
  $('undo').disabled=!historyBack.length;$('redo').disabled=!historyNext.length
  $('ratio').innerHTML=icon(p.vertical?'smartphone':'monitor')+(p.vertical?'9:16':'16:9')+icon('chevrons-up-down','small')
  $('frame').classList.toggle('vertical',p.vertical)
  $('addShot').disabled=p.clips.length>=24
  assets();shotList();timeline();seek(selected);sound()
}
$('ratio').onclick=()=>{remember();p.vertical=!p.vertical;commit(selected,false)}
$('remove').onclick=()=>{remember();p.clips.splice(selected,1);commit(selected)}
$('loop').onclick=()=>{loop=!loop;$('loop').classList.toggle('chosen',loop)}
$('mute').onclick=()=>{p.mute=!p.mute;sound();save()}
function sound(){
  const has=p.clips.some(c=>src(c)?.audio)
  $('mute').disabled=!has;$('mute').title=has?'原声开关（同时影响导出）':'当前粗剪没有原声'
  $('mute').innerHTML=icon(!has||p.mute?'volume-x':'volume-2')
  player.muted=!!p.mute;standby.muted=true
}
function mark(){
  for(const id of ['shots','strip']){
    const parent=$(id)
    Array.from(parent.children).forEach((x,i)=>x.classList.toggle('selected',i===selected))
  }
  if(!$('board').hidden)$('shots').children[selected]?.scrollIntoView({block:'nearest'})
}
function updateTime(){
  const total=length(),position=cap(offset(selected)+at,0,total)
  $('now').textContent=format(position)
  $('needle').style.left=(total?position*100/total:0)+'%'
  const x=total?position/total*$('track').clientWidth:0,el=$('trackScroll')
  if(x<el.scrollLeft||x>el.scrollLeft+el.clientWidth-14)el.scrollLeft=Math.max(0,x-50)
}
function pause(){
  playing=false;player.pause();standby.pause();$('play').innerHTML=icon('play')
}
function cue(v,c,delta=0){
  const s=src(c)
  if(!s||s.missing){
    if(v.hasAttribute('src')){v.removeAttribute('src');v.load()}
    return
  }
  const same=v.src===s.url
  if(!same)v.src=s.url
  const t=c.start+Math.min(c.duration-.01,delta)
  if(!same||Math.abs(v.currentTime-t)>.012)v.currentTime=t
}
function seek(i,delta=0,carry=false){
  pause();finished=false;changeId++;selected=i;at=delta
  const c=p.clips[i],s=src(c)
  if(carry){[player,standby]=[standby,player]}
  player.hidden=false;standby.hidden=true
  cue(player,c,delta);cue(standby,p.clips[i+1]||(loop?p.clips[0]:null))
  $('frame').hidden=!c||!s||s.missing
  $('empty').hidden=!$('frame').hidden
  if(!$('empty').hidden){
    $('empty').innerHTML=icon('clapperboard')+'<b>'+(c?'这个镜头的原片不可用':sources.length?'从一句话开始剪辑':'把视频拖到这里')+'</b><span>'+(c?'替换这个镜头，或重新导入原视频':sources.length?'在左侧写下分镜描述，按 Ctrl + Enter 生成粗剪':'视频只在本机处理，原片保持不变')+'</span>'+(sources.length?'':'<button class="primary" id="firstImport">选择本地视频</button>')
    if($('firstImport'))$('firstImport').onclick=()=>importFiles()
  }
  sound();mark();updateTime()
  if(carry)play()
}
async function play(){
  if(!p.clips.length)return
  if(finished)seek(0)
  if($('frame').hidden){toast('请先替换失效镜头');return}
  const id=changeId
  playing=true;$('play').innerHTML=icon('pause')
  try{await player.play()}catch(e){if(id===changeId&&e.name!=='AbortError'){pause();toast('预览失败，请检查原片或更换视频')}}
}
function tick(){
  if(playing&&player.readyState>=2&&!player.seeking){
    const c=p.clips[selected]
    at=cap(player.currentTime-c.start,0,c.duration);updateTime()
    if(at>=c.duration-.012||player.ended){
      if(selected+1<p.clips.length)seek(selected+1,0,true)
      else if(loop)seek(0,0,true)
      else{pause();at=c.duration;finished=true;updateTime()}
    }
  }
  requestAnimationFrame(tick)
}
$('frame').onclick=$('play').onclick=()=>playing?pause():play()
$('next').onclick=()=>seek((selected+1)%p.clips.length)
$('back').onclick=()=>seek(Math.max(0,selected-1))
$('fullscreen').onclick=()=>{
  const big=$('monitor').classList.toggle('big')
  $('fullscreen').innerHTML=icon(big?'minimize-2':'maximize')
}

function variants(index){
  pause()
  if(!sources.some(s=>!s.missing)){importFiles();return}
  const original=p.clips[index],adding=!original
  const duration=original?.duration||p.seconds
  present(adding?'添加镜头':'替换第 '+num(index)+' 镜',
    '<div class="flex"><input id="query" type="text" aria-label="画面内容" maxlength="50" placeholder="描述你想要的画面" value="'+esc(original?.label)+'"><button class="primary" id="search">'+icon('search')+'找画面</button></div>'+
    '<p id="hint">从已导入的视频中寻找画面，点选缩略图即可使用。</p><div id="choices" class="variants"></div>',true)
  const field=$('query'),button=$('search'),target=$('choices')
  let req=0
  const find=async()=>{
    const label=field.value.trim()
    if(!label){field.focus();return}
    const r=++req
    button.disabled=true;target.innerHTML=''
    $('hint').textContent='正在检索本地画面…'
    const candidates=await fw.variants({label,duration})
    if(!target.isConnected||req!==r)return
    button.disabled=false
    const warn=candidates.length&&candidates[0].sim<.398
    $('hint').textContent=!candidates.length?'没有可用素材':warn?'没找到明显匹配的画面。可以换个描述，或从下方手动挑选。':'按画面相似度排列，点选即可'+(adding?'添加到片尾。':'替换。')
    for(const c of candidates){
      const s=src(c)
      const item=document.createElement('button')
      const current=c.id===original?.id&&c.frame===original.frame
      item.className='variant'+(current?' selected':'')
      item.innerHTML='<img src="'+esc(s.frames[c.frame].thumb)+'"><b>'+(current?'当前 · ':'')+esc(s.name)+'</b><small>'+format(c.start)+' – '+format(c.start+c.duration)+'</small>'
      item.onclick=()=>{
        hide();remember();p.clips[index]={...c,label,check:false}
        commit(index);tab(true)
      }
      target.append(item)
    }
  }
  field.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter')find()}
  field.oninput=()=>{
    req++;button.disabled=false;target.replaceChildren()
    $('hint').textContent='按 Enter 搜索新画面'
  }
  button.onclick=find;field.select()
  if(!adding)find()
}
$('addShot').onclick=()=>variants(p.clips.length)
$('swap').onclick=()=>variants(selected)
function trimDialog(i){
  pause()
  const c=p.clips[i],s=src(c)
  if(!s||s.missing){toast('原视频失效，先替换镜头');return}
  const max=Math.floor(s.duration*30+.001)/30,min=Math.min(.4,c.duration)
  present('修剪第 '+num(i)+' 镜 · '+c.label,'<video playsinline id="trimVideo"></video>'+
    '<div class="flex"><span class="truncate">'+esc(s.name)+'</span><span class="spacer"></span><span id="interval"></span><button class="outline" id="audition">'+icon('play')+'预览片段</button></div>'+
    '<div class="field"><span>入点 / 秒</span><input aria-label="入点滑块" type="range" id="inSlide" step="any" min="0" max="'+(max-min)+'"><input type="number" id="inNum" aria-label="入点" step="0.1" min="0"></div>'+
    '<div class="field"><span>时长 / 秒</span><input aria-label="时长滑块" type="range" id="lenSlide" step="any" min="'+min+'" max="'+Math.min(max,30)+'"><input type="number" id="lenNum" aria-label="时长" step="0.1" min="'+min+'"></div>'+
    '<p>可以在整条原片内移动入点，时长最多 30 秒。手动修剪允许跨越原片切点。</p>'+footer('应用修剪'),true)
  let start=c.start,duration=c.duration
  const v=$('trimVideo');v.muted=!!p.mute;v.src=s.url
  function refresh(end=false){
    v.pause()
    $('inSlide').value=start;$('lenSlide').value=duration
    $('inNum').value=Number(start.toFixed(3));$('lenNum').value=Number(duration.toFixed(3))
    $('interval').textContent=format(start)+' – '+format(start+duration)
    v.currentTime=end?start+duration-1/30:start
  }
  function change(el){
    if(!el.value.trim()||!Number.isFinite(+el.value)){refresh();return}
    if(el.id.startsWith('in')){
      start=cap(round(+el.value),0,max-min)
      duration=Math.min(duration,max-start)
    }else duration=cap(round(+el.value),min,Math.min(30,max-start))
    refresh(el.id.startsWith('len'))
  }
  for(const id of ['inSlide','lenSlide'])$(id).oninput=()=>change($(id))
  for(const id of ['inNum','lenNum'])$(id).onchange=()=>change($(id))
  refresh()
  $('audition').onclick=()=>{if(v.paused){v.currentTime=start;v.play().catch(()=>{})}else v.pause()}
  v.onpause=()=>{if($('audition'))$('audition').innerHTML=icon('play')+'预览片段'}
  v.onplay=()=>{
    $('audition').innerHTML=icon('pause')+'暂停'
    function check(){
      if(v.paused||!v.isConnected)return
      if(v.currentTime>=start+duration-.01)v.pause()
      else requestAnimationFrame(check)
    }
    requestAnimationFrame(check)
  }
  $('ok').onclick=()=>{
    hide();remember()
    const mid=start+duration/2
    const f=s.frames.reduce((a,b)=>Math.abs(a.t-mid)<Math.abs(b.t-mid)?a:b)
    Object.assign(c,{start,duration,lo:f.lo,hi:f.hi,frame:s.frames.indexOf(f),check:false})
    commit(i)
  }
}
$('trim').onclick=()=>trimDialog(selected)
$('export').onclick=()=>{
  pause()
  if(p.clips.some(c=>src(c)?.missing)){message('原片不可用','请先移除或替换缺少原视频的镜头。');return}
  const audio=p.clips.some(c=>src(c)?.audio)
  const unsure=p.clips.filter(c=>c.check).length
  present('导出成片','<p>'+esc(p.title)+'　·　'+p.clips.length+' 个镜头　·　'+format(length())+'</p>'+
    '<div class="field"><span>画面</span><select aria-label="导出画质" id="quality"><option value="1">'+(p.vertical?'1080 × 1920':'1920 × 1080')+'　高清</option><option value="0">'+(p.vertical?'720 × 1280':'1280 × 720')+'　小文件</option></select></div>'+
    '<div class="field"><span>原声</span><input id="keep" aria-label="保留原声" type="checkbox" '+(!audio?'disabled':p.mute?'':'checked')+'><label for="keep">'+(audio?'保留视频原声':'所选视频没有音轨')+'</label></div>'+
    '<p>MP4　·　H.264　·　30 帧/秒<br>保留完整构图，不同宽高比的镜头会补黑边。'+(unsure?'<br><span class="warn">'+unsure+' 个镜头待确认，建议先预览。</span>':'')+'</p>'+footer('选择保存位置'))
  $('ok').onclick=async()=>{
    const opts={hd:$('quality').value==='1',vertical:p.vertical,mute:!$('keep').checked}
    hide()
    const result=await busy('正在导出成片',()=>fw.export(opts))
    if(!result)return
    present('成片已保存','<p>'+esc(result.dest)+'</p><p>'+result.width+' × '+result.height+'　·　'+format(result.duration)+'　·　'+(result.audio?'含原声':'无声')+'</p><div class="modalFoot"><button data-close>完成</button><button class="primary" id="show">'+icon('folder-open')+'打开所在文件夹</button></div>')
    $('show').onclick=()=>{fw.reveal();hide()}
  }
}
$('help').onclick=()=>{
  pause()
  present('镜织使用指南',
    '<p><strong>01　选择素材</strong><br>点「导入素材」或拖入视频。点左上角项目名可以新建、切换、重命名和还原示例。</p>'+
    '<p><strong>02　写下画面</strong><br>用逗号或换行分镜，例如「沙丘 2 秒，雪地里的徒步者，海浪 4 秒」。生成粗剪会重排整条时间线，可以撤销。</p>'+
    '<p><strong>03　逐镜修改</strong><br>拖动镜头排序，双击修剪。用替换单独搜索新画面。清单下方显示原片时间，时间线上方显示成片时间。</p>'+
    '<p><strong>04　核对再导出</strong><br>模型只按采样画面选镜，可能漏掉瞬间动作或选错。待确认是提醒，未标记也请检查。项目自动保存在本机，请勿移动原片。</p>'+
    '<div class="line"></div><p>空格 播放　← → 切镜　R 替换　T 修剪　F 放大<br>Ctrl + Enter 生成　Ctrl + Z 撤销　Ctrl + Y 重做</p>'+
    '<p>FrameWeave 1.0　·　Chinese-CLIP　·　离线运行</p>')
}
document.addEventListener('keydown',e=>{
  if(e.isComposing||!p||modal.open)return
  if(e.ctrlKey&&e.key==='Enter'){e.preventDefault();$('generate').click();return}
  if(e.ctrlKey&&e.key.toLowerCase()==='k'){e.preventDefault();$('revise').click();return}
  if(['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return
  const key=e.key.toLowerCase()
  let id
  if(e.ctrlKey)id=key==='z'?'undo':key==='y'?'redo':null
  else if(key==='escape'&&$('monitor').classList.contains('big'))id='fullscreen'
  else id=({' ':'play',arrowleft:'back',arrowright:'next',delete:'remove',t:'trim',r:'swap',f:'fullscreen',f1:'help'})[key]
  if(id){e.preventDefault();$(id).click()}
})
fw.open().then(data=>{accept(data);tick()}).catch(report)


$('revise').onclick=()=>{
  pause()
  const i=selected+1
  const examples=p.id==='demo'&&p.ids.includes('demo')&&p.clips.length>=2?
   ['第二镜换成沙丘，片尾多留一秒','把最后一镜移到开头','在片尾加一段湖上的小船 2 秒']:
   ['第'+i+'镜改成 2 秒','把最后一镜移到开头','在片尾加一段天空 3 秒']
  present('一句话改片','<div class="revBox"><textarea id="instruction" maxlength="400" placeholder="例如，第二镜换成森林，片尾多留一秒" aria-label="剪辑指令"></textarea></div>'+
    '<p>按书写顺序逐条修改，支持换镜、调时长、移动、交换、添加和删除。其他镜头保持原样。</p>'+
    '<div id="suggestions">'+examples.map(t=>'<button class="outline">'+esc(t)+'</button>').join('')+'</div>'+
    '<p id="changes" role="status"></p><div class="variants" id="compare"></div>'+
    '<div class="modalFoot"><button data-close>取消</button><button class="primary" id="review">'+icon('sparkles')+'预览修改</button></div>',true)
  const input=$('instruction'),review=$('review'),result=$('changes'),compare=$('compare')
  let pending=null,version=0
  const invalidate=()=>{
    version++;pending=null;review.disabled=false
    review.innerHTML=icon('sparkles')+'预览修改';result.textContent='';compare.replaceChildren()
  }
  for(const b of $('suggestions').children)b.onclick=()=>{input.value=b.innerText;invalidate();input.focus()}
  input.oninput=invalidate
  input.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();review.click()}}
  review.onclick=async()=>{
    if(pending){
      hide();remember();p.clips=pending.clips;commit(pending.selected)
      tab(true);toast('已更新 '+pending.log.length+' 处，Ctrl + Z 可以整批撤销')
      return
    }
    const old=version
    review.disabled=true;review.textContent='正在匹配画面…'
    try{
      await writing
      const r=await fw.revise(input.value)
      if(!review.isConnected||old!==version)return
      pending=r;result.className='';result.textContent=r.log.join('\n')
      compare.innerHTML=r.clips.map((c,index)=>{
        const f=src(c)?.frames[c.frame]
        return '<div class="variation '+(JSON.stringify(c)===JSON.stringify(p.clips[index])?'':'changed')+'">'+(f?'<img src="'+esc(f.thumb)+'">':'')+'<small>'+num(index)+' · '+Number(c.duration.toFixed(2))+'s</small><div class="truncate">'+esc(c.label)+'</div></div>'
      }).join('')
      review.innerHTML=icon('check')+'应用修改'
      review.scrollIntoView({block:'nearest'})
    }catch(e){if(old===version){result.className='warn';result.textContent=e.message;review.textContent='预览修改'}}
    finally{if(old===version)review.disabled=false}
  }
  input.focus()
}
