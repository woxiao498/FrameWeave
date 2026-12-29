'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const {createHash} = require('node:crypto')
const root = path.resolve(__dirname, '..')
const dist = path.join(root, 'dist')
const app = path.join(dist, 'FrameWeave')
if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('请在 Windows x64 上构建')
if (fs.existsSync(dist)) throw new Error('请先把现有 dist 移到安全的位置。构建不会覆盖已有项目。')
const here = (...names) => path.join(root, ...names)
function copy(name, target = name) {
  const source = here(name), dest = path.join(app, target)
  fs.mkdirSync(path.dirname(dest), {recursive:true})
  fs.cpSync(source, dest, {recursive:true, errorOnExist:true, force:false})
}
const template = JSON.parse(fs.readFileSync(here('demo/index.json')))
if (template.path !== '远方.mp4' || template.size !== fs.statSync(here('demo/远方.mp4')).size) throw Error('示例索引与原片不符')
const meta = JSON.parse(fs.readFileSync(here('engine/model/meta.json')))
if (createHash('sha256').update(fs.readFileSync(here('engine/model/vocab.txt'))).digest('hex') !== meta.sha256['vocab.txt']) throw Error('词表校验失败')
for (const file of ['main.js','preload.js','bin/resources/app/main.js','bin/resources/app/package.json','docs/credits.md','Launcher.cs',
  'engine/edit.js','engine/media.js','engine/revise.js','engine/vision.js','engine/LICENSE-ffmpeg.txt','engine/LICENSE-onnxruntime.txt',
  'engine/ThirdPartyNotices.txt','engine/model/LICENSE.txt','engine/model/meta.json','engine/model/vocab.txt',
  'demo/index.json','demo/project.json','demo/远方.mp4',
  'ui/app.ico','ui/app.js','ui/icons.js','ui/index.html','ui/logo.png','ui/logo.svg','ui/style.css','ui/LICENSE-lucide.txt']) copy(file)
template.frames.forEach((_,i) => copy('demo/'+i+'.jpg'))
for (const mod of ['onnxruntime-node','onnxruntime-common','jpeg-js']) {
  const base = 'node_modules/'+mod+'/'
  copy(base+'package.json')
  if (mod === 'jpeg-js') {
    for(const part of ['lib','index.js','LICENSE']) copy(base+part)
  } else {
    copy(base+'dist')
    if (mod==='onnxruntime-node') copy(base+'bin/napi-v6/win32/x64')
  }
}
const csc = path.join(process.env.WINDIR, 'Microsoft.NET','Framework64','v4.0.30319','csc.exe')
execFileSync(csc, ['/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll',
  '/win32icon:'+here('ui/app.ico'),'/out:'+path.join(dist,'镜织.exe'),here('Launcher.cs')],{windowsHide:true,stdio:'inherit'})
console.log('已构建 dist/镜织.exe 和 dist/FrameWeave')
