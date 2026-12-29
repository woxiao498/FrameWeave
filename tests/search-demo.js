'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const media=require('../engine/media'),v=require('../engine/vision'),e=require('../engine/edit')
const dir=path.join(__dirname,'../demo')
;(async()=>{
  const asset=media.readIndex(dir)
  assert.deepEqual([...new Set(asset.frames.map(f=>f.lo))],[0,6,12,18,24,30,36,42,48,54])
  const phrases=['金色的雪山','秋天的森林公路','海浪拍打礁石','海边张开双臂的人','银河星空','沙漠里的沙丘','雪地里的徒步者','湖面上的小船','黑夜里的灯光','航拍树林里的柏油路','一只柯基犬']
  const expected=[18,6,0,24,30,12,36,42,54,48,-1]
  let hits=0
  for(const [i,label] of phrases.entries()){
    const q=await v.sentence(label)
    const results=e.rank([asset],q,3)
    console.log(label,'目标时间',expected[i],'前3段',results.filter((a,k)=>results.findIndex(x=>x.lo===a.lo)===k).slice(0,3).map(a=>[a.lo,+a.sim.toFixed(3)]))
    if(results[0].lo===expected[i])hits++
    if(expected[i]===-1)assert.ok(e.plan([asset],[{label,duration:3}],[q])[0].check)
  }
  console.log('Top1',hits,'/10')
  const prompt=phrases.slice(0,5).join('，')
  const shots=e.parse(prompt,3)
  const timeline=e.plan([asset],shots,await Promise.all(shots.map(s=>v.sentence(s.label))))
  console.table(timeline)
  assert.deepEqual(timeline.map(c=>c.lo),expected.slice(0,5))
  if(process.argv.includes('--save'))fs.writeFileSync(path.join(dir,'project.json'),JSON.stringify({id:'demo',title:'山海之间',ids:['demo'],prompt,seconds:3,clips:timeline,vertical:false},null,2))
  process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
