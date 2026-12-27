// Fake camera only. Supply a 25 fps Y4M portrait with shoulders in TEMP/KrythTest/body.y4m.
const {app,BrowserWindow,ipcMain}=require("electron")
const path=require('path'),fs=require('fs'),{spawn}=require('child_process')
const root=process.env.APP_ROOT||__dirname
app.setPath('userData',path.join(app.getPath('temp'),'kryth-body-run'))
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required')
app.commandLine.appendSwitch('mute-audio')
app.commandLine.appendSwitch('use-file-for-fake-video-capture',path.join(app.getPath('temp'),'KrythTest','body.y4m'))
app.commandLine.appendSwitch('use-fake-device-for-media-stream')
app.commandLine.appendSwitch('use-fake-ui-for-media-stream')

app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:1440,height:940,useContentSize:true,show:false,webPreferences:{offscreen:true,backgroundThrottling:false,preload:path.join(root,'bridge.cjs')}})
 const w=win.webContents
 ipcMain.handle('status',()=>({ready:true}))
 require(path.join(root,'web/wav-cache.cjs'))(ipcMain,path.join(root,'profile'))
 let count=0
 ipcMain.handle('testwav',()=>fs.readFileSync(process.env['SONG'+(++count%2)]))
 ipcMain.handle('snapshot',async (_,name)=>fs.writeFileSync(path.join(__dirname,'.',name+'.png'),(await w.capturePage()).resize({width:1100}).toPNG()))
 w.on('console-message',e=>{console.log(e.message)})
 await win.loadFile(path.join(root,'web/index.html'))
 const result=await w.executeJavaScript(`(async()=>{
 const $=id=>document.getElementById(id)
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const until=async fn=>{for(let i=0;i<350;i++){if(fn())return;await wait(100)}throw Error($('vocalStatus').textContent)}
 await until(()=>!$('loading'))
 const select=async id=>{
 const d=$('character');d.value=id;d.dispatchEvent(new Event('change'))
 await until(()=>!d.disabled)
 if(d.value!==id)throw Error($('castStatus').textContent)
 }
 const action=id=>document.querySelector('[data-act="'+id+'"]').click()

 const change=(id,value)=>{const a=$(id);a.value=value;a.dispatchEvent(new Event('change'));if(a.value!==value)throw Error(id+' '+value)}

 const cam=await import('./camera.js')
 const info=()=>console.log(JSON.stringify(cam.cameraTest()),$('bodyInfo').textContent)
 await select('')
 change('bodyMode','arms')
 $('camToggle').click()
 $('settings').click()
 await until(()=>cam.cameraTest().tracking&&$('bodyInfo').textContent.includes('aktiv'));info()
 await studio.snapshot('BodyCheck')
 for(const id of ['veyra','phoenix']){
 await select(id);await wait(1400);info()
 }
 change('bodyMode','torso');await wait(2500);info()
 await select('0');await until(()=>$('bodyInfo').textContent.includes('Gästen'));info()
 await select('');await until(()=>$('bodyInfo').textContent.includes('aktiv'))
 action('Emote');await until(()=>$('bodyInfo').textContent.includes('Pausiert'));info()
 change('bodyMode','off');await until(()=>$('bodyInfo').textContent.includes('Für Varek'));info()
 $('camToggle').click()
 return 'DONE'
  })()`)
 console.log(result);app.quit()
}).catch(e=>{console.error(e);app.exit(1)})
setTimeout(()=>{app.exit(2)},110000)

