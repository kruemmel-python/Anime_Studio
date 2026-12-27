const {contextBridge,ipcRenderer:ipc}=require('electron')
contextBridge.exposeInMainWorld('studio',{wavCache:(key,value)=>ipc.invoke('wav-cache',key,value),status:()=>ipc.invoke('status'),audio:x=>ipc.send('audio',x),feedback:f=>ipc.on('feedback',(_,x)=>f(x)),save:b=>ipc.invoke('save',b),snapshot:n=>ipc.invoke('snapshot',n),testwav:()=>ipc.invoke('testwav')})

