const {app,BrowserWindow,ipcMain}=require('electron'),fs=require('fs'),path=require('path')
app.setPath('userData',path.resolve('test-profile-special2'))
const log=console.log
app.whenReady().then(async()=>{
 const w=new BrowserWindow({width:1440,height:940,autoHideMenuBar:true,show:false,webPreferences:{offscreen:true,backgroundThrottling:false,preload:path.resolve('cast-bridge.cjs')}})
 ipcMain.handle('picture',(_,n,data)=>{if(['crypt','ofrenda'].includes(n))fs.writeFileSync('preview-'+n+'.webp',Buffer.from(data.split(',')[1],'base64'))})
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
  await w.loadFile(path.join(process.env.APP_ROOT||__dirname,'web/index.html'))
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

   const T=await import('three')
   const {makeRoom,disposeRoom}=await import('./rooms.js')
   const scene=new T.Scene(),cam=new T.PerspectiveCamera(33,2,.02,60)
   const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
   r.setSize(640,320);r.toneMapping=T.ACESFilmicToneMapping
   const l=new T.DirectionalLight(0xffead5,2);l.position.set(1,3,3)
   scene.add(new T.HemisphereLight(0xd8eaff,0x6977be,1.3),l)
   cam.position.set(0,1.7,3.15);cam.lookAt(0,1.56,0)
   for(const key of ['crypt','ofrenda']){
    const room=await makeRoom(null,key,'fantasy')
    scene.add(room);r.render(scene,cam)
    await window.inspect.picture(key,r.domElement.toDataURL('image/webp',.94))
    const pixels=()=>{
     const a=new Uint8Array(640*320*4),gl=r.getContext()
     gl.readPixels(0,0,640,320,gl.RGBA,gl.UNSIGNED_BYTE,a)
     return a
    }
    const first=pixels(),mesh=room.getObjectByName('Kerzenflammen')
    const data=mesh.geometry.getAttribute('flame').array
    const saved=data.slice()
    room.updateCandles(.32);r.render(scene,cam)
    let changed=pixels().filter((v,i)=>Math.abs(v-first[i])>18).length
    if(!changed||!data.every(Number.isFinite)||!saved.every((v,i)=>i%4!==2||v!==data[i]))throw Error('Flames static')
    console.log(key,mesh.count,'flames',changed,'changed channels')
    scene.remove(room);disposeRoom(room)
   }
   r.dispose()
   await actor('11')
   console.log(el('roomName').textContent)
  })
  await run(async()=>{for(let i=0;i<15;i++)await new Promise(requestAnimationFrame)})
  await capture('Gruft')
  await run(()=>document.querySelector('[data-cam="0"]').click())
  await capture('Gruft-Nah')
  await run(async()=>{document.querySelector('[data-cam="1"]').click();await actor('12');console.log(el('roomName').textContent)})
  await run(async()=>{for(let i=0;i<15;i++)await new Promise(requestAnimationFrame)})
  await capture('Ofrenda')
  await run(()=>document.querySelector('[data-cam="2"]').click())
  await capture('Ofrenda-Totale')
  await run(async()=>{await setRoom('crypt','auto');await actor('11');await actor('12');if(el('roomName').textContent!=='Mondgruft')throw Error('restore');await setRoom('ofrenda','auto')})
  console.log('PASS')
 }catch(e){console.error(e)}finally{app.quit()}
})
