'use strict'
// Test the output of npm run build without downloading any external dependencies.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const dist = path.resolve(__dirname, '../dist')
const app = path.join(dist,'FrameWeave')
const file = name => path.join(app,name)
const text = name => fs.readFileSync(file(name),'utf8')

test('Windows 包只带发行内容，排除本地项目和凭据', () => {
  assert.ok(fs.statSync(path.join(dist,'镜织.exe')).size>0)
  const names = fs.readdirSync(app,{recursive:true})
  assert.deepEqual(names.filter(n=>/(?:^|[/\\])(?:\.git|data|\.env|\.cache|session|workspace\.json)(?:[/\\]|$)|\.(?:log|part|tmp|onnx|exe)$/i.test(n)),[])
  assert.deepEqual(names.filter(n=>/\.mp4$/i.test(n)),[path.join('demo','远方.mp4')])
  for (const name of ['bin/resources/app/main.js','main.js','preload.js','ui/index.html','ui/icons.js','ui/app.js','ui/style.css','docs/credits.md']) {
    assert.ok(fs.statSync(file(name)).size>0,name)
  }
})

test('示例索引引用相对路径，时间线与缩略图完整', () => {
  const media=JSON.parse(text('demo/index.json'))
  const project=JSON.parse(text('demo/project.json'))
  assert.equal(media.path,'远方.mp4')
  assert.equal(media.size,fs.statSync(file('demo/远方.mp4')).size)
  assert.equal(project.clips.length,5)
  assert.equal(project.clips.reduce((a,c)=>a+c.duration,0),15)
  for(const c of project.clips){
    assert.equal(c.id,media.id)
    const frame=media.frames[c.frame]
    assert.ok(c.start>=frame.lo&&c.start+c.duration<=frame.hi+.001)
    assert.ok(fs.statSync(file('demo/'+c.frame+'.jpg')).size>0)
  }
})

test('启动器模型校验值与随包清单一致，依赖可离线加载', () => {
  const meta=JSON.parse(text('engine/model/meta.json'))
  const code=text('Launcher.cs')
  for(const name of ['visual.onnx','text.onnx']){
    assert.ok(code.includes(meta.sha256[name]))
    assert.ok(code.includes(String(meta.sizes[name])))
  }
  const sum=createHash('sha256').update(fs.readFileSync(file('engine/model/vocab.txt'))).digest('hex')
  assert.equal(sum,meta.sha256['vocab.txt'])
  for(const mod of ['jpeg-js','onnxruntime-common','onnxruntime-node'])assert.ok(require(file('node_modules/'+mod)))
  assert.equal(require(file('engine/vision')).tokenize('晴天').length,52)
})
