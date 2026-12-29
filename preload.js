'use strict'
const {contextBridge,ipcRenderer,webUtils}=require('electron')
const api={}
for(const name of ['open','save','load','create','remove','detach','choose','plan','variants','revise','export','reveal','stop','reset','window']){
  api[name]=arg=>ipcRenderer.invoke('fw:'+name,arg).then(r=>{
    if(!r.ok)throw new Error(r.message)
    return r.value
  })
}
api.drop=files=>api.choose(Array.from(files,f=>webUtils.getPathForFile(f)))
api.events=f=>ipcRenderer.on('progress',(_,value)=>f(value))
contextBridge.exposeInMainWorld('fw',api)
