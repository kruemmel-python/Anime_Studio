const {app,BrowserWindow,ipcMain}=require('electron'),fs=require('fs'),path=require('path')
app.setPath('userData',path.resolve('test-profile-rooms-ui'))
const log=s=>fs.appendFileSync('studio-check.log',String(s)+'\n')
app.whenReady().then(async()=>{
 const w=new BrowserWindow({width:1440,height:940,autoHideMenuBar:true,show:false,webPreferences:{offscreen:true,backgroundThrottling:false,preload:path.resolve('cast-bridge.cjs')}})
 ipcMain.handle('status',()=>({ready:true,test:false}))
 w.webContents.on('console-message',e=>log(e.message.slice(0,320)))
 const run=fn=>w.webContents.executeJavaScript('('+fn.toString()+')()')
 const capture=async name=>{
  await new Promise(r=>setTimeout(r,450))
  await w.webContents.capturePage()
  await new Promise(r=>setTimeout(r,500))
  const pic=await w.webContents.capturePage()
  fs.writeFileSync(name+'.png',pic.resize({width:1000}).toPNG())
 }
 w.webContents.on('did-finish-load',()=>{const [a,b]=w.getContentSize();w.webContents.setZoomFactor(Math.min(1,b/780,a/1100))})
 try{
  await w.loadFile('web/index.html')
  await run(async()=>{
   window.wait=async fn=>{for(let i=0;i<350;i++){if(fn())return;await new Promise(r=>setTimeout(r,40))}throw Error('Timeout '+fn)}
   window.el=id=>document.getElementById(id)
   await wait(()=>!el('loading'))
   window.setRoom=async(key,genre)=>{
    el('rooms').click()
    el('roomGrid').querySelector('[data-room="'+key+'"]').click()
    el('roomStyle').value=genre;el('roomStyle').onchange()
    await el('roomApply').onclick()
    if(el('studioLibrary').open||el('roomError').textContent)throw Error(key+genre+' failed')
   }
   window.actor=async value=>{el('character').value=value;await el('character').onchange();if(el('character').value!==value)throw Error('Character lost')}
   await setRoom('japan','auto')
   if(el('roomDetails').textContent!=='Science-Fiction')throw Error('Varek style')
   el('rooms').click()
  })
  await capture('Studio-Bibliothek')
  await run(()=>el('roomClose').click())
  await capture('Varek-Japan')
  await run(()=>document.querySelector('[data-cam="2"]').click())
  await capture('Japan-Totale')
  await run(()=>document.querySelector('[data-cam="0"]').click())
  await capture('Japan-Nah')
  await run(()=>document.querySelector('[data-cam="1"]').click())
  await run(async()=>{
   await actor('4')
   await setRoom('brazil','auto')
   if(el('roomDetails').textContent!=='Modern')throw Error('Dog style')
  })
  await capture('Welpe-Brasilien')
  await run(async()=>{
   const power=el('power').value
   const canvas=el('view').querySelector('canvas')
   for(const c of Array.from(el('roomGrid').children).slice(1)){
    for(const g of Array.from(el('roomStyle').options).slice(1)){
     await setRoom(c.dataset.room,g.value)
     if(el('roomName').textContent!==c.querySelector('span').textContent||el('roomDetails').textContent!==g.textContent||el('character').value!=='4'||el('power').value!==power||canvas!==el('view').querySelector('canvas'))throw Error('Mismatch')
     await new Promise(requestAnimationFrame)
    }
    console.log(c.dataset.room+' OK')
   }
   await setRoom('brazil','auto')
   await actor('')
   if(el('roomName').textContent!=='Japan')throw Error('restore Varek')
   await actor('4')
   if(el('roomName').textContent!=='Brasilien')throw Error('restore dog')
   await setRoom('archive','auto')
   await actor('')
  })
  await w.loadFile('web/index.html')
  await run(async()=>{for(let i=0;i<300;i++){
   if(!document.getElementById('loading')&&document.getElementById('roomName').textContent==='Japan')return
   await new Promise(r=>setTimeout(r,50))
  }throw Error('reload failed')})
  log('PASS all 50 set variants, archive, Varek and Welpe, persistence after reload')
  app.quit()
 }catch(e){log(e.stack);app.exit(1)}
})
setTimeout(()=>{log('timeout');app.exit(2)},320000)

