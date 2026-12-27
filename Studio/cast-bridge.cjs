const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('studio',{status:()=>ipcRenderer.invoke('status'),feedback:()=>{},snapshot:()=>ipcRenderer.invoke('snapshot')})
contextBridge.exposeInMainWorld('inspect',{preview:()=>ipcRenderer.invoke('preview'),picture:(n,data)=>ipcRenderer.invoke('picture',n,data)})
