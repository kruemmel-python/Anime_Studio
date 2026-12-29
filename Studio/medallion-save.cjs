const fs=require('node:fs/promises'),path=require('node:path')
module.exports=({win,ipcMain,dialog})=>{
 ipcMain.handle('medallion-save',async({sender},name,ext,bytes)=>{
  if(sender!==win.webContents||!['glb','stl'].includes(ext)||typeof name!=='string'||!(bytes instanceof Uint8Array)||bytes.length<84||bytes.length>96*1024**2)throw Error('Ungültiger Export')
  const view=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(ext==='glb'?view.toString('ascii',0,4)!=='glTF'||view.readUInt32LE(8)!==view.length:84+50*view.readUInt32LE(80)!==view.length)throw Error('Fehler im Meshformat')
  const title='Medaillon-'+name.replace(/[^\p{L}\p{N} _-]/gu,'').slice(0,70)
  const {canceled,filePath}=await dialog.showSaveDialog(win,{title:'Medaillon speichern',defaultPath:title+'.'+ext,filters:[{name:ext.toUpperCase(),extensions:[ext]}]})
  if(canceled||!filePath)return false
  if(path.extname(filePath).toLowerCase()!=='.'+ext)throw Error('Bitte die Endung .'+ext+' verwenden.')
  await fs.writeFile(filePath,view)
  return filePath
 })
}
