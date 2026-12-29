'use strict'
const path=require('node:path'), fs=require('node:fs')
const media=require('../engine/media'),v=require('../engine/vision'),e=require('../engine/edit')
const dir=path.join(__dirname,'../demo')
;(async()=>{
  console.time('构建索引')
  const asset=await media.index(path.join(dir,'远方.mp4'),dir,null,(p,t)=>{if(Math.floor(p*100)%10===0)console.log(t)})
  asset.path=asset.name;asset.mtime=0;asset.id='demo'
  media.saveIndex(dir,asset)
  console.timeEnd('构建索引')
  console.log('采样数',asset.frames.length,'切点',[...new Set(asset.frames.map(f=>f.lo))])
  process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
