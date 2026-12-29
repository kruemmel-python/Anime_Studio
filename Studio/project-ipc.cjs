const fs=require('node:fs/promises'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const {pathToFileURL}=require('node:url')
const {Projects,stamp,assetName,validate}=require('./project-store.cjs')

function register({win,ipcMain,dialog,profile,root=__dirname}){
 const url=pathToFileURL(path.join(root,'web','index.html')).href
 const store=new Projects(profile)
 const start=store.init().then(()=>store.compact()).then(()=>null,e=>e)
 const builtins=new Map()
 const filters=[{name:'KRYTH-Projekt',extensions:['kryth']}]
 let current=null,pending=null,busy=false
 const safeName=name=>name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').slice(0,100)||'Projekt'
 const handle=async(event,op,arg={})=>{
  if(event.sender!==win.webContents||event.senderFrame!==event.sender.mainFrame||event.senderFrame.url!==url)throw Error('Ungültiger Absender')
  const error=await start
  if(error)throw error
  switch(op){
  case 'start':return store.start(arg.size)
  case 'append':return store.append(arg.id,arg.bytes)
  case 'abort':return store.abort(arg.id)
  case 'read':return store.slice(arg.hash,arg.offset)
  case 'builtin':{
   const name=arg.name
   if(typeof name!=='string'||!assetName.test(name))throw Error('Unbekannte Ressource')
   if(builtins.has(name))return builtins.get(name)
   const source=name.startsWith('cast/')?path.resolve(root,'../characters/Articulated',name.slice(5)):path.join(root,'web',name)
   const asset={name,role:'builtin',...await store.addFile(source)}
   builtins.set(name,asset)
   return asset
  }
  case 'history':return (await store.history()).map(s=>({key:stamp(s),saved:s.saved,title:s.title,auto:!!s.auto}))
  case 'open':{
   const {canceled,filePaths}=await dialog.showOpenDialog(win,{properties:['openFile'],filters})
   if(canceled||!filePaths?.length)return null
   const target=filePaths[0]
   if(path.extname(target).toLowerCase()!=='.kryth')throw Error('Bitte eine .kryth-Datei wählen.')
   const list=await store.open(target)
   pending={list,target}
   return list[0]
  }
  case 'recover':{
   const s=(await store.history()).find(v=>stamp(v)===arg.key)
   if(!s)throw Error('Version nicht gefunden')
   for(const f of s.files)store.pins.add(f.hash)
   pending={list:[s],target:null}
   return s
  }
  case 'accept':{
   if(!pending)throw Error('Kein geöffnetes Projekt')
   const {list,target}=pending
   current={target,id:list[0].id}
   pending=null
   if(target){
    // Re-key imported history locally. Archive names and dates never select files.
    const now=Date.now()
    for(const [i,s] of list.entries())await store.remember({...s,saved:now-i})
    await store.compact()
   }
   return target?path.basename(target):null
  }
  case 'save':{
   const auto=arg.kind==='auto'
   const same=current&&current.id===arg.project.id&&!arg.fork
   const s=validate({...arg.project,id:same?current.id:randomUUID(),saved:Date.now(),auto})
   if(!s.files.every(f=>store.pins.has(f.hash)))throw Error('Projektressource nicht bereit')
   let target=same?current.target:null
   if(!auto){
    if(!target||arg.kind==='as'){
     const res=await dialog.showSaveDialog(win,{defaultPath:safeName(s.title)+'.kryth',filters})
     if(res.canceled||!res.filePath)return null
     target=res.filePath
     if(path.extname(target).toLowerCase()!=='.kryth')throw Error('Dateiname muss mit .kryth enden.')
    }
    await store.save(target,s)
   }
   await store.remember(s)
   current={target,id:s.id}
   await store.compact()
   return {id:s.id,name:target?path.basename(target):null}
  }
  default:throw Error('Unbekannte Projektoperation')
  }
 }
 ipcMain.handle('project',async(event,op,arg)=>{
  if(busy)throw Error('Projekt wird gerade bearbeitet')
  busy=true
  try{return await handle(event,op,arg)}
  finally{busy=false}
 })
 win.on('closed',()=>{
  for(const id of store.transactions.keys())store.abort(id).catch(()=>{})
 })
}
module.exports=register
