'use strict'
const Edit=(()=>{
  const cap=(n,a,b)=>Math.max(a,Math.min(b,n))
  const round=x=>Math.round(x*30)/30
  function format(sec){
    const d=Math.round(sec*10)
    return [Math.floor(d/600),Math.floor(d/10)%60].map(x=>String(x).padStart(2,'0')).join(':')+'.'+d%10
  }
  function parse(input,fallback=3){
    let parts=input.trim().split(/(?:->|[，,。！!？?；;、→>\n|]+|然后|接着|最后|再切到|再看|再到|再来|再(?=到达|停在|进入|回到|出现))/u)
    const shots=[]
    for(let raw of parts){
      raw=raw.trim().replace(/^(?:\d+[、.．)\s]\s*|首先|先|再|然后|接着|最后|以)+/u,'').replace(/^(?:切到|看向|看到|看|停在|回到|给我|来一段|转到|来到|是|用)/u,'').trim()
      if(!raw) continue
      const time=raw.match(/[（(]?\s*(\d+(?:\.\d+)?)\s*(?:秒钟?|s)[）)]?\s*$/i)
      const duration=time ? Number(time[1]) : Number(fallback)
      if(!Number.isFinite(duration)||duration<.5||duration>30) throw Error('每个镜头可以设为 0.5 到 30 秒')
      let label=(time?raw.slice(0,time.index):raw).replace(/(?:开场|开头|结尾|收尾|结束)$/u,'').trim()
      if(!label) continue
      if(label.length>50) throw Error('一个镜头最多写 50 个字，可以用逗号分镜')
      shots.push({label,duration:round(duration)})
    }
    if(!shots.length)throw Error('写下想看的画面，比如「深蓝的海浪，山上的星空」')
    if(shots.length>24)throw Error('一次最多剪 24 个镜头，请减少分句')
    return shots
  }
  function trim(start,duration,hi,lo=0){
    let d=Math.min(round(duration),Math.floor((hi-lo)*30+.001)/30)
    return {duration:d,start:cap(round(start),lo,hi-d)}
  }
  function dot(a,b){
    let s=0
    for(let i=0;i<a.length;i++)s+=a[i]*b[i]
    return s
  }
  function rank(sources,query,seconds){
    const rows=[]
    for(let s of sources){
      if(s.missing)continue
      for(let [i,f] of s.frames.entries()){
        let {start,duration}=trim(f.t-seconds/2,seconds,f.hi,f.lo)
        if(duration<.3)continue
        const sim=dot(query,f.vec)
        const score=sim-.018*(1-duration/seconds)-.002*Math.abs(f.t-start-duration/2)/seconds
        rows.push({id:s.id,frame:i,start,duration,sim,score,lo:f.lo,hi:f.hi})
      }
    }
    rows.sort((a,b)=>b.score-a.score)
    const shortlist=[]
    for(let a of rows){
      if(!shortlist.some(b=>overlap(a,b)>.35))shortlist.push(a)
      if(shortlist.length>=36)break
    }
    return shortlist
  }
  function overlap(a,b){
    if(a.id!==b.id)return 0
    return Math.max(0,Math.min(a.start+a.duration,b.start+b.duration)-Math.max(a.start,b.start))/Math.min(a.duration,b.duration)
  }
  // Score several partial timelines together so that two sentences can compete for one shot.
  function plan(sources,phrases,queries){
    let paths=[{score:0,clips:[]}]
    for(const [i,{label,duration}] of phrases.entries()){
      let rows=rank(sources,queries[i],duration)
      if(!rows.length)throw Error('请先导入一段可用的视频')
      let more=[]
      for(let path of paths)for(let a of rows){
        const repeat=path.clips.reduce((v,b)=>Math.max(v,overlap(a,b)),0)
        const same=path.clips.some(b=>a.id===b.id&&a.lo===b.lo)
        // Heuristic review flag on this model's cosine scale, not a confidence percentage.
        const forced=a.sim<.398 || rows[0].sim-a.sim>.045 || repeat>.4
        more.push({score:path.score+a.score-.047*repeat-(same?.007:0),clips:[...path.clips,{...a,label,check:forced}]})
      }
      paths=more.sort((a,b)=>b.score-a.score).slice(0,10)
    }
    return paths[0].clips
  }
  return {format,parse,rank,trim,plan,round,cap}
})()
if(typeof module!=='undefined')module.exports=Edit
