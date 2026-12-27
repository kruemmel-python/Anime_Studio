const {app,BrowserWindow,ipcMain}=require('electron'),fs=require('fs'),path=require('path')
app.setPath('userData',path.resolve('test-profile-rooms'))
app.whenReady().then(()=>{
 const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,preload:path.resolve('cast-bridge.cjs')}})
 ipcMain.handle('picture',(_,n,data)=>{
  if(!/^(thumb-)?[a-z]+$/.test(n))throw Error(n)
  fs.writeFileSync(n==='overview'?'Studioauswahl.png':'web/studios/'+n+'.webp',Buffer.from(data.split(',')[1],'base64'))
 })
 ipcMain.handle('snapshot',()=>app.quit())
 w.webContents.on('console-message',e=>fs.appendFileSync('room-preview.log',e.message.slice(0,600)+'\n'))
 w.loadFile('web/room-preview.html')
 setTimeout(()=>app.quit(),90000)
})
