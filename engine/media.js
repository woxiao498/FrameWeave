'use strict'
const {spawn}=require('node:child_process')
const fs=require('node:fs')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const vision=require('./vision')
const {round}=require('./edit')
const exts=['mp4','m4v','mov','webm','mkv','avi','mts','m2ts','mpg','mpeg','ts']
function guard(signal){
  if(signal?.aborted)throw Error('已取消')
}
async function run(bin,args,signal,onBytes){
  guard(signal)
  const proc=spawn(path.join(__dirname,bin+'.exe'),['-v','error',...args],{windowsHide:true,stdio:['ignore','pipe','pipe']})
  const cancel=()=>proc.kill()
  signal?.addEventListener('abort',cancel,{once:true})
  let err='',out=[]
  const closed=new Promise(resolve=>{
    proc.once('error',e=>{err=e.message;resolve(-1)})
    proc.once('close',resolve)
  })
  proc.stderr.on('data',d=>err=(err+d.toString()).slice(-1200))
  try{
    for await (const chunk of proc.stdout){
      guard(signal)
      if(onBytes)await onBytes(chunk)
      else out.push(chunk)
    }
    const status=await closed
    guard(signal)
    if(status!==0)throw Error('视频处理失败，文件可能损坏或格式不支持。\n'+err.trim().slice(-250))
    return Buffer.concat(out).toString()
  }finally{
    signal?.removeEventListener('abort',cancel)
    if(proc.exitCode==null)proc.kill()
    await closed
  }
}
const ff=(args,signal,cb)=>run('ffmpeg',['-nostdin','-hide_banner','-threads','4',...args],signal,cb)
const local=['-protocol_whitelist','file,pipe','-format_whitelist','mov,matroska,webm,avi,mpegts,mpeg,m4v,asf']
async function probe(file,signal){
  const info=JSON.parse(await run('ffprobe',[...local,'-show_streams','-show_format','-of','json',file],signal))
  const v=info.streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic)
  const duration=Number(v?.duration)||Number(info.format.duration)
  if(!v||!Number.isFinite(duration)||duration<.4)throw Error('视频太短或无法读取，至少需要 0.4 秒')
  const audio=info.streams.find(s=>s.codec_type==='audio')
  const rotate=(v.side_data_list||[]).some(x=>Math.abs(x.rotation)%180===90)
  return {duration,width:rotate?v.height:v.width,height:rotate?v.width:v.height,
          audio:audio?.codec_name||'',codec:v.codec_name,format:info.format.format_name,pixel:v.pix_fmt}
}
function difference(a,b){
  // Compare corresponding coarse samples plus global colour histograms.
  let change=0
  const hist=new Int32Array(48)
  for(let i=0;i<a.length;i+=3*11){
    for(let c=0;c<3;c++){
      let x=a[i+c],y=b[i+c]
      change+=Math.abs(x-y)
      hist[16*c+(x>>4)]++;hist[16*c+(y>>4)]--
    }
  }
  let n=Math.ceil(a.length/33)*3
  return change/n>42 && hist.reduce((s,v)=>s+Math.abs(v),0)/n>.42
}
async function index(file,dir,signal,progress=()=>{}){
  const stat=fs.statSync(file)
  if(!stat.isFile()||!exts.includes(path.extname(file).toLowerCase().slice(1)))throw Error('请选择本地视频文件')
  const meta=await probe(file,signal)
  const {duration,width,height,codec,audio}=meta
  const direct=(codec==='h264'&&/^(yuv420p|yuvj420p)$/.test(meta.pixel)&&meta.format.includes('mov')&&(!audio||audio==='aac'||audio==='mp3'))||
    (['vp8','vp9','av1'].includes(codec)&&/\.webm$/i.test(file))
  const frames=[],n=224*224*3
  fs.mkdirSync(dir,{recursive:true})
  let prev,buf=Buffer.alloc(n),k=0,count=0,first=0,lo=0,last=-1e5
  const fps=duration>1800?2:4
  const step=duration>1800?3:duration>300?1.5:1
  const finish=hi=>{for(let j=first;j<frames.length;j++)frames[j].hi=hi;first=frames.length;lo=hi}
  const analyze=async rgb=>{
    const t=count++/fps
    if(t>=duration)return
    const cut=prev && t-lo>=.5 && duration-t>.32 && difference(prev,rgb)
    prev=rgb
    if(cut)finish(round(t))
    if(!cut&&t-last<step)return
    const vec=await vision.picture(rgb)
    guard(signal)
    const thumb=vision.thumbnail(rgb,width/height)
    const i=frames.length
    fs.writeFileSync(path.join(dir,i+'.jpg'),thumb)
    frames.push({t,lo,vec})
    last=t
    progress((t/duration)*(direct?1:.68),'识别画面 · '+frames.length+' 个采样点')
  }
  await ff([...local,'-i',file,'-map','0:V:0','-an','-vf','fps='+fps+':start_time=0,scale=224:224:flags=bicubic','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],signal,async chunk=>{
    for(let p=0;p<chunk.length;){
      const size=Math.min(n-k,chunk.length-p)
      chunk.copy(buf,k,p,p+size);p+=size;k+=size
      if(k===n){await analyze(buf);k=0;buf=Buffer.allocUnsafe(n)}
    }
  })
  if(!frames.length||count/fps<duration-Math.max(1,duration*.03))throw Error('未能完整读取视频，请检查时长或文件是否损坏')
  finish(duration)
  if(!direct){
    progress(.68,'生成兼容预览')
    await ff(['-y',...local,'-i',file,'-map','0:V:0','-map','0:a:0?','-vf',
      'scale=1280:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,fps=30,format=yuv420p',
      '-c:v','libx264','-threads','4','-preset','veryfast','-g','30','-crf','21','-c:a','aac','-ac','2','-progress','pipe:1',path.join(dir,'preview.mp4')],signal,b=>{
      const time=b.toString().match(/out_time_us=(\d+)/)
      if(time)progress(.68+.32*Math.min(1,+time[1]/1e6/duration),'生成兼容预览')
    })
  }
  return {...meta,name:path.basename(file),path:file,size:stat.size,mtime:stat.mtimeMs,proxy:!direct,frames}
}
function saveIndex(dir,item){
  const frames=item.frames.map(({vec,...f})=>({...f,vec:Buffer.from(vec.buffer,vec.byteOffset,vec.byteLength).toString('base64')}))
  fs.writeFileSync(path.join(dir,'index.json'),JSON.stringify({...item,frames}))
}
function readIndex(dir){
  const item=JSON.parse(fs.readFileSync(path.join(dir,'index.json'),'utf8'))
  for(const f of item.frames)f.vec=new Float32Array(Uint8Array.from(Buffer.from(f.vec,'base64')).buffer)
  return item
}
function valid(s){
  try{
    const st=fs.statSync(s.path)
    return st.size===s.size&&(!s.mtime||Math.abs(st.mtimeMs-s.mtime)<1)
  }catch{return false}
}
async function render(sources,clips,opts,dest,signal,progress=()=>{}){
  if(!Array.isArray(clips)||!clips.length||clips.length>24)throw Error('时间线需要 1 到 24 个镜头')
  if(fs.existsSync(dest))throw Error('这个文件名已存在。请换个名字，原文件会保留。')
  let h=opts.hd?1080:720,w=opts.hd?1920:1280
  if(opts.vertical)[w,h]=[h,w]
  const withAudio=!opts.mute&&clips.some(c=>sources.find(s=>s.id===c.id)?.audio)
  const folder=fs.mkdtempSync(path.join(path.dirname(dest),'.frameweave-'))
  try{
    const files=[]
    for(let [i,c] of clips.entries()){
      const s=sources.find(x=>x.id===c.id)
      if(!s||!valid(s))throw Error('原片已移动或修改，请重新导入')
      if(!Number.isFinite(c.start)||!Number.isFinite(c.duration)||c.start<-.001||c.start+c.duration>s.duration+.04||c.duration<.25||c.duration>30.01)throw Error('第 '+(i+1)+' 个镜头超出了原片范围')
      const frames=Math.round(c.duration*30),secs=(frames/30).toFixed(6)
      progress(.94*i/clips.length,'渲染镜头 '+(i+1)+' / '+clips.length)
      const name='shot'+i+'.mov'
      const args=[...local,'-ss',String(Math.max(0,c.start)),'-t',secs,'-i',s.path]
      if(withAudio&&!s.audio)args.push('-f','lavfi','-i','anullsrc=r=48000:cl=stereo')
      args.push('-map','0:V:0','-vf','setpts=PTS-STARTPTS,fps=30,scale='+w+':'+h+
        ':force_original_aspect_ratio=decrease:force_divisible_by=2:reset_sar=1,pad='+w+':'+h+
        ':(ow-iw)/2:(oh-ih)/2:black,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=1,trim=end_frame='+frames,
        '-c:v','libx264','-threads','5','-crf','17','-preset','veryfast','-video_track_timescale','90000')
      if(withAudio)args.push('-map',s.audio?'0:a:0':'1:a:0','-af','aresample=48000:async=1:first_pts=0,apad,atrim=end_sample='+(1600*frames)+',asetpts=PTS-STARTPTS','-ac','2','-c:a','pcm_s16le')
      else args.push('-an')
      await ff([...args,'-map_metadata','-1','-t',secs,path.join(folder,name)],signal)
      files.push("file '"+name+"'")
    }
    const list=path.join(folder,'list.txt'),temp=path.join(folder,randomUUID()+'.mp4')
    fs.writeFileSync(list,files.join('\n'))
    progress(.96,'封装 MP4')
    await ff(['-f','concat','-safe','1','-i',list,'-c:v','copy',...(withAudio?['-c:a','aac','-b:a','192k']:['-an']),'-movflags','+faststart',temp],signal)
    const check=await probe(temp,signal)
    if(Math.abs(check.duration-clips.reduce((a,c)=>a+c.duration,0))>.09||!!check.audio!==!!withAudio)throw Error('成片时长或音轨校验失败')
    guard(signal)
    fs.copyFileSync(temp,dest,fs.constants.COPYFILE_EXCL)
    progress(1,'导出完成')
    return check
  }finally{
    fs.rmSync(folder,{force:true,recursive:true,maxRetries:3})
  }
}
module.exports={exts,index,saveIndex,readIndex,valid,render,probe}
