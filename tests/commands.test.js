
'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {revise}=require('../engine/revise')
const clips=Array.from({length:5},(_,i)=>({id:'a',start:6*i+3,duration:3,label:'镜头'+i,frame:i,lo:i*6,hi:i*6+6}))
const query=async(label,duration)=>({id:'b',start:0,lo:0,hi:6,frame:1,duration,label})
test('一批指令保持原片时间，在同一切点范围内延长',async()=>{
 const r=await revise(clips,'第二镜换成沙丘，片尾多留一秒',query)
 assert.equal(r.clips[1].label,'沙丘')
 assert.equal(r.clips[4].duration,4)
 assert.equal(r.clips[4].start,26)
 for(const i of [0,2,3])assert.deepEqual(r.clips[i],clips[i])
 assert.equal(clips[4].duration,3)
})
test('移动、删除、换位、插入按指令顺序执行',async()=>{
 const r=await revise(clips,'把第五个镜头移到开头，再删掉第二镜，交换第一镜和最后一镜，在片尾加一段大海 2.5秒',query)
 assert.deepEqual(r.clips.map(c=>c.label),['镜头3','镜头1','镜头2','镜头4','大海'])
 assert.equal(r.clips[4].duration,2.5)
 const z=await revise(clips,'第3镜调到2秒，第一镜缩短半秒',query)
 assert.equal(z.clips[2].duration,2)
 assert.equal(z.clips[0].duration,2.5)
})
test('批次中途失败不改旧版本，拒绝不存在的镜头、超长或模糊指令',async()=>{
 for(const command of ['删除第二镜，删掉第十镜','让人跑起来','第二镜延长到10秒','第二镜换成','第0镜改成3秒','第五镜缩短四秒']){
   await assert.rejects(()=>revise(clips,command,query))
 }
 assert.equal(clips.length,5)
 assert.equal(clips[1].start,9)
})
