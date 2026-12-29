const fs=require('node:fs/promises'),{randomUUID}=require('node:crypto')
module.exports=function({win,ipcMain,dialog}){
 let job=null,busy=false
 async function end(commit=false){
  const current=job;job=null
  if(!current)return false
  const {handle,temp,path}=current
  try{
   await handle.close()
   if(commit){await fs.rename(temp,path);return true}
  }finally{await fs.unlink(temp).catch(()=>{})}
  return false
 }
 win.webContents.once('destroyed',()=>end().catch(()=>{}))
 ipcMain.handle('film-file',async({sender},op,data,pos)=>{
  if(sender!==win.webContents||busy)throw Error('Export nicht verfügbar')
  busy=true
  try{
   if(op==='start'){
    if(job)throw Error('Export läuft bereits')
    const {filePath:path,canceled}=await dialog.showSaveDialog(win,{title:'Musikvideo speichern',defaultPath:'KRYTH.webm',filters:[{name:'WebM',extensions:['webm']}]})
    if(canceled||!path||sender.isDestroyed())return false
    if(!/\.webm$/i.test(path))throw Error('Bitte eine .webm-Datei wählen')
    const temp=path+'.'+randomUUID()+'.part'
    job={temp,path,handle:await fs.open(temp,'wx')}
    if(sender.isDestroyed())return end()
    return true
   }
   if(op==='finish'||op==='cancel')return await end(op==='finish')
   if(!job||op!=='write'||!(data instanceof Uint8Array)||data.length>8388608||!Number.isSafeInteger(pos)||pos<0||pos>256*1024**3)throw Error('Ungültiger Videoblock')
   for(let at=0;at<data.length;){
    const {bytesWritten}=await job.handle.write(data,at,data.length-at,pos+at)
    if(!bytesWritten)throw Error('Schreiben fehlgeschlagen')
    at+=bytesWritten
   }
  }finally{busy=false}
 })
}
