const {app,BrowserWindow,session,ipcMain,dialog}=require('electron')
const {spawn}=require('node:child_process'),path=require('node:path'),fs=require('node:fs')
const test=process.argv.includes('--test')
if(test){
 app.commandLine.appendSwitch('use-file-for-fake-video-capture',path.join(require('node:os').tmpdir(),'KrythTest','test.y4m'))
 app.commandLine.appendSwitch('use-fake-device-for-media-stream')
 app.commandLine.appendSwitch('use-file-for-fake-audio-capture',path.join(__dirname,'test.wav'))
}
app.setPath('userData',path.join(__dirname,test?'test-profile-face':'profile'))
function log(s){if(test){try{fs.appendFileSync(path.join(__dirname,'selftest.log'),String(s)+'\n')}catch{}}}
let win,voice,ready={ready:false}
function emit(msg){
 if('ready' in msg||msg.error)ready=msg
 if(win&&!win.isDestroyed())win.webContents.send('feedback',msg)
}
function speech(){
 const runtime=app.isPackaged?path.join(__dirname,'runtime','python.exe'):path.join(__dirname,'env','Scripts','python.exe')
 voice=spawn(runtime,['-I','-B','-u','voice.py'],{cwd:__dirname,windowsHide:true})
 voice.on('error',e=>emit({error:e.message}))
 voice.on('exit',()=>emit({error:'Sprachdienst beendet'}))
 voice.stdin.on('error',()=>{})
 voice.stderr.on('data',d=>log(d.toString()))
 require('readline').createInterface({input:voice.stdout}).on('line',l=>{try{emit(JSON.parse(l))}catch{log(l)}})
}
if(!test&&!app.requestSingleInstanceLock())app.quit()
else app.whenReady().then(()=>{
 app.on('second-instance',()=>{win?.restore();win?.focus()})
 session.defaultSession.setPermissionRequestHandler((wc,p,cb,d)=>cb(wc===win.webContents&&p==='media'&&wc.getURL()===require('node:url').pathToFileURL(path.join(__dirname,'web','index.html')).href))
 win=new BrowserWindow({title:'KRYTH • Podcast-Studio',width:1440,height:940,minWidth:1060,minHeight:760,show:!test,backgroundColor:'#101116',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'bridge.cjs'),contextIsolation:true,sandbox:true,backgroundThrottling:false}})
 function adapt(){
  // Windows can report an empty client area while minimizing or restoring.
  if(!win || win.isDestroyed() || win.isMinimized() || win.webContents.isDestroyed())return
  const [w,h]=win.getContentSize()
  const zoom=Math.min(1,h/780,w/1100)
  if(Number.isFinite(w) && Number.isFinite(h) && zoom>0)win.webContents.setZoomFactor(zoom)
 }
 win.on('restore',adapt)
 win.on('resize',adapt);win.webContents.on('did-finish-load',adapt)
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault())
 require('./web/wav-cache.cjs')(ipcMain,app.getPath('userData'))
 require('./character-save.cjs')({win,ipcMain,dialog})
 require('./medallion-save.cjs')({win,ipcMain,dialog})
 require('./film-save.cjs')({win,ipcMain,dialog})
 require('./project-ipc.cjs')({win,ipcMain,dialog,profile:app.getPath('userData')})
 ipcMain.on('audio',(_,p)=>{
  if(!voice?.stdin.writable||voice.stdin.writableLength>(p.scan!==undefined?2097152:262144)){
   if(p.scan!==undefined)emit({scan:p.scan,failed:'Sprachdienst ausgelastet'})
   return
  }
  if(test&&process.argv.includes('--audio-test')&&p.pcm&&p.id===2&&!win.laughTest){win.laughTest=true;emit({id:p.id,laugh:.90,speech:.1})}
  if(p.pcm)p.pcm=Buffer.from(p.pcm).toString('base64')
  voice.stdin.write(JSON.stringify(p)+'\n')
 })
 ipcMain.handle('status',()=>({...ready,test,cameraCheck:test&&!process.argv.includes("--audio-test")}))
 ipcMain.handle('save',async(_,data)=>{
  let filePath
  if(test)filePath=path.join(__dirname,'probe.webm')
  else ({filePath}=await dialog.showSaveDialog(win,{defaultPath:'Varek-'+Date.now()+'.webm',filters:[{name:'WebM-Video',extensions:['webm']}]}))
  if(!filePath)return false
  await fs.promises.writeFile(filePath,Buffer.from(data));return true
 })
 if(test){
  log('Test start '+new Date().toISOString())
  win.webContents.on('console-message',e=>log(e.message))
  ipcMain.handle('testwav',()=>fs.readFileSync(path.join(__dirname,'test.wav')))
  ipcMain.handle('snapshot',async(_,name)=>{
   const pic=await win.webContents.capturePage()
   fs.writeFileSync(path.join(__dirname,name.replace(/[^a-z0-9]/gi,'')+'.png'),pic.toPNG())
   if(name==='finished')setTimeout(()=>app.quit(),250)
  })
  setTimeout(()=>app.exit(2),90000)
 }
 speech()
 win.loadFile(path.join(__dirname,'web','index.html'))
})
app.on('window-all-closed',()=>app.quit())
app.on('before-quit',()=>voice?.kill())








