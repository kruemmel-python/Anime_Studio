const fs=require('node:fs/promises'),path=require('node:path')
module.exports=({win,ipcMain,dialog})=>{
 ipcMain.handle('character-save',async({sender},name,ext,bytes)=>{
  if(sender!==win.webContents||!['glb','krythchar'].includes(ext)||typeof name!=='string'||!(bytes instanceof Uint8Array)||bytes.length<12||bytes.length>48*1024**2)throw Error('Ungültiger Export')
  const view=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(ext==='glb'?view.toString('ascii',0,4)!=='glTF'||view.readUInt32LE(8)!==view.length:JSON.parse(view.toString()).krythchar!==1)throw Error('Ungültige Figur')
  const title='KRYTH-'+name.replace(/[^\p{L}\p{N} _-]/gu,'').slice(0,40)
  const {canceled,filePath}=await dialog.showSaveDialog(win,{title:'Charakter speichern',defaultPath:title+'.'+ext,filters:[{name:ext.toUpperCase(),extensions:[ext]}]})
  if(canceled||!filePath)return false
  if(path.extname(filePath).toLowerCase()!=='.'+ext)throw Error('Bitte die Endung .'+ext+' verwenden.')
  await fs.writeFile(filePath,view)
  return filePath
 })
}
