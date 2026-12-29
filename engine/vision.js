'use strict'
const fs=require('node:fs')
const path=require('node:path')
const ort=require('onnxruntime-node')
const jpeg=require('jpeg-js')
const model=path.join(__dirname,'model')
const vocab=new Map(fs.readFileSync(path.join(model,'vocab.txt'),'utf8').split(/\r?\n/).map((x,i)=>[x,i]))
const {mean,std}=require('./model/meta.json')
const sessions={}, cache=new Map()
async function load(key){
  if(!sessions[key])sessions[key]=ort.InferenceSession.create(path.join(model,key+'.onnx'),{
    executionProviders:['cpu'],intraOpNumThreads:4,interOpNumThreads:1,
    graphOptimizationLevel:'all',logSeverityLevel:3
  }).catch(e=>{delete sessions[key];throw e})
  return sessions[key]
}
function tokenize(text){
  let pieces=text.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu,'').match(/[\p{Script=Han}]|[a-z0-9]+|[^\s]/gu)||[]
  let ids=[101]
  for(let piece of pieces){
    let pos=0,part=[]
    while(pos<piece.length){
      let e=piece.length,id
      for(;e>pos;e--){
        id=vocab.get((pos?'##':'')+piece.slice(pos,e))
        if(id!==undefined)break
      }
      if(id===undefined){part=[100];break}
      part.push(id);pos=e
    }
    ids.push(...part)
  }
  ids=ids.slice(0,51)
  ids.push(102)
  return ids.concat(Array(52-ids.length).fill(0))
}
async function embed(s,feeds){
  const result=await s.run(feeds)
  const v=result[s.outputNames[0]].data
  const norm=Math.sqrt(v.reduce((a,b)=>a+b*b,0))
  if(v.length!==512 || !(norm>1e-8))throw Error('视觉模型没有返回有效结果')
  return Float32Array.from(v,x=>x/norm)
}
async function sentence(text){
  if(cache.has(text))return cache.get(text)
  const session=await load('text'), ids=tokenize(text.length<=43?'一张'+text+'的照片':text),feeds={}
  for(const name of session.inputNames){
    const arr=name==='input_ids'?ids:name==='attention_mask'?ids.map(x=>x?1:0):ids.map(()=>0)
    feeds[name]=new ort.Tensor('int64',BigInt64Array.from(arr,BigInt),[1,52])
  }
  const v=await embed(session,feeds)
  if(cache.size>=150)cache.clear()
  cache.set(text,v)
  return v
}
const area=224*224
const table=mean.map((m,c)=>Float32Array.from({length:256},(_,i)=>(i/255-m)/std[c]))
async function picture(rgb){
  const session=await load('visual')
  const data=new Float32Array(area*3)
  for(let i=0,k=0;i<area;i++){
    data[i]=table[0][rgb[k++]]
    data[i+area]=table[1][rgb[k++]]
    data[i+2*area]=table[2][rgb[k++]]
  }
  return embed(session,{[session.inputNames[0]]:new ort.Tensor('float32',data,[1,3,224,224])})
}
function thumbnail(rgb,ratio){
  const w=ratio>=1?224:Math.max(8,Math.round(192*ratio))
  const h=ratio<1?192:Math.max(8,Math.round(224/ratio))
  const data=Buffer.alloc(w*h*4,255)
  for(let i=0;i<w*h;i++){
    let k=(Math.floor(Math.floor(i/w)*224/h)*224+Math.floor((i%w)*224/w))*3
    data[4*i]=rgb[k];data[4*i+1]=rgb[k+1];data[4*i+2]=rgb[k+2]
  }
  return jpeg.encode({width:w,height:h,data},79).data
}
module.exports={load,sentence,picture,thumbnail,tokenize}
