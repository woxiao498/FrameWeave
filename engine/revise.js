
'use strict'
const {round,cap,parse}=require('./edit')
const cn='零一二三四五六七八九'
function number(s){
  s=s.replace(/两/g,'二')
  if(s==='半')return .5
  if(/^\d+(?:\.\d+)?$/.test(s))return Number(s)
  if(s.length===1&&cn.includes(s))return cn.indexOf(s)
  const m=s.match(/^([一二三]?)十([一二三四五六七八九]?)$/)
  return m?(m[1]?cn.indexOf(m[1]):1)*10+cn.indexOf(m[2]):NaN
}
const ref='(片头|开头|第一幕|首镜|开场|结尾|片尾|末尾|最后(?:一个|一)?(?:镜头|镜|段)?|第?[0-9一二三四五六七八九十两]+(?:个)?(?:镜头|镜|段|幕))'
const match=expr=>new RegExp('^'+expr+'$')
const del=match('(?:删掉|删除|去掉|删|移除)'+ref)
const move=match(ref+'(?:挪到|移到|放到|调到|移至|放在)'+ref)
const swap=match('(?:交换|对调|互换)'+ref+'(?:和|跟|与)'+ref)
const duration=match(ref+'(?:的)?(?:时长)?(?:再)?(多留|少留|加长到|加长|缩短到|缩短|延长到|延长|保留|变成|改成|改为|设为|调到|留|增加|减少|加|减)?([\\d.半零一二三四五六七八九十两]+)秒(?:钟)?')
const replace=match(ref+'(?:换成|改为|改成|换为|替换成|替换为)(.+)')
const add=match('(?:在)?(片头|开头|片尾|结尾|最后)?(?:添加|增加|加上|接上|追加|加|插入)(?:一段|一镜|一个镜头|一个)?(.+)')
async function revise(original,input,query,seconds=3){
  const clips=original.map(c=>({...c})),log=[]
  let selected=0
  function locate(v){
    const n=/^(开头|首镜|开场|片头|第一幕)$/.test(v)?1:
      /^(最后|片尾|末尾|结尾)/.test(v)?clips.length:number(v.replace(/第|个|镜头|段|镜|幕/g,''))
    if(!Number.isInteger(n)||n<1||n>clips.length)throw Error('找不到「'+v+'」，当前共有 '+clips.length+' 镜')
    return n-1
  }
  const commands=input.trim().normalize('NFKC').split(/[,;。！!、\n]+/).map(x=>x.trim()).filter(Boolean)
  if(!commands.length||commands.length>12)throw Error('一次可以写 1 到 12 条指令')
  for(const raw of commands){
    const cmd=raw.replace(/^(?:请|帮我|把|将|再|然后|接着|\s)+/,'').replace(/\s+(?=[^a-zA-Z])/g,'').replace(/(?<=[^\x00-\x7f])\s+/g,'')
    let m
    if((m=del.exec(cmd))){
      const i=locate(m[1])
      if(clips.length===1)throw Error('请至少保留一个镜头')
      log.push('移除「'+clips[i].label+'」')
      clips.splice(i,1);selected=Math.min(i,clips.length-1)
    }else if((m=move.exec(cmd))||(m=swap.exec(cmd))){
      const a=locate(m[1]),b=locate(m[2])
      if(a===b)throw Error('这两个位置是同一镜')
      if(swap.test(cmd)){
        const first=clips[a];clips[a]=clips[b];clips[b]=first
        log.push('交换第 '+(a+1)+' 镜和第 '+(b+1)+' 镜')
      }else{
        clips.splice(b,0,clips.splice(a,1)[0])
        log.push('「'+clips[b].label+'」移到第 '+(b+1)+' 镜')
      }
      selected=b
    }else if((m=duration.exec(cmd))){
      const i=locate(m[1]),c=clips[i],n=number(m[3])
      let d=round(/^(增加|加长|多留|延长|加)$/.test(m[2])?c.duration+n:/^(缩短|少留|减少|减)$/.test(m[2])?c.duration-n:n)
      if(!Number.isFinite(d)||d<.5||d>30)throw Error('时长需在 0.5 到 30 秒之间')
      const lo=Math.min(c.start,c.lo),hi=Math.max(c.start+c.duration,c.hi)
      if(d>hi-lo+.00001)throw Error('「'+c.label+'」所在片段只有 '+Number((hi-lo).toFixed(2))+' 秒，跨切点请用修剪')
      log.push('「'+c.label+'」从 '+Number(c.duration.toFixed(2))+' 秒改为 '+Number(d.toFixed(2))+' 秒')
      c.start=cap(c.start,lo,hi-d);c.duration=d;selected=i
    }else if((m=replace.exec(cmd))||(m=add.exec(cmd))){
      const adding=add.test(cmd)
      if(adding&&clips.length>=24)throw Error('时间线最多 24 镜')
      const i=adding?(/^(开头|片头)$/.test(m[1])?0:clips.length):locate(m[1])
      const parts=parse(m[2],adding?seconds:clips[i].duration)
      if(parts.length!==1)throw Error('请分别描述每个新增或替换的镜头')
      const {label,duration:d}=parts[0]
      const c=await query(label,d)
      log.push((adding?'新增':'替换')+'第 '+(i+1)+' 镜为「'+label+'」'+(c.check?' · 待确认':'')+(c.duration+.02<d?' · 原片仅 '+Number(c.duration.toFixed(2))+' 秒':''))
      clips.splice(i,adding?0:1,c);selected=i
    }else throw Error('还没学会「'+raw+'」。请参考下面的指令写法，原时间线已保留。')
  }
  return {clips,selected,log}
}
module.exports={revise}
