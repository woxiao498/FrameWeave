const {test}=require('node:test')
const assert=require('node:assert/strict')
const {parse,plan,rank,trim,format}=require('../engine/edit')
test('中文分镜、节奏、英文和数字时长',()=>{
  assert.deepEqual(parse('先看雪山 2.5秒，再穿过森林，最后停在海边。',4).map(x=>[x.label,x.duration]),[['雪山',2.5],['穿过森林',4],['海边',4]])
  assert.deepEqual(parse('a red car -> 夜空3s\n  夕阳',2).map(x=>x.label),['a red car','夜空','夕阳'])
  assert.throws(()=>parse('，。   ',3))
  assert.throws(()=>parse('湖水 80秒',3))
})
test('选镜根据向量，避开同一段，不越过切点',()=>{
  const frames=[{t:1,lo:0,hi:2,vec:[1,0]},{t:3,lo:2,hi:5,vec:[0,1]},{t:7,lo:5,hi:9,vec:[.99,.1]}]
  const sources=[{id:'r',duration:9,frames}]
  assert.equal(rank(sources,[0,1],3)[0].start,2)
  let result=plan(sources,parse('甲，乙，丙',3),[[1,0],[0,1],[1,0]])
  assert.equal(new Set(result.map(x=>x.frame)).size,3)
  assert.equal(result[1].frame,1)
  for(const shot of result) {
    const f=frames[shot.frame]
    assert.ok(shot.start>=f.lo && shot.start+shot.duration<=f.hi+.0001)
  }
  assert.equal(format(61.2),'01:01.2')
  assert.equal(trim(8,3,9).start,6)
})
test('无素材和断链不伪造镜头',()=>{
  assert.throws(()=>plan([],parse('甲',3),[[1]]))
  assert.deepEqual(rank([{missing:true,frames:[{vec:[1]}]}],[1],3),[])
})
