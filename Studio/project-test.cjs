const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const os=require('node:os')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {Projects,stamp,validate,parse,chunkSize}=require('./project-store.cjs')
const ipc=require('./project-ipc.cjs')

async function fixture(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'kryth-project-test-'))
 t.after(async()=>{
  assert.equal(path.dirname(dir),os.tmpdir())
  assert.match(path.basename(dir),/^kryth-project-test-/)
  await fs.rm(dir,{recursive:true,force:true})
 })
 const store=await new Projects(dir).init()
 const payload=Buffer.alloc(chunkSize+7,53)
 const tx=await store.start(payload.length)
 assert.equal(await store.append(tx,payload.subarray(0,chunkSize)),null)
 const hash=await store.append(tx,payload.subarray(chunkSize))
 const entry={name:'Änderung.wav',role:'audio',modified:123,size:payload.length,hash}
 const s={version:1,id:randomUUID(),title:'Duett',saved:Date.now(),state:{actor:'thai',time:4,room:{key:'germany',style:'fantasy'},clips:[{id:'ballad-open',length:12}]},files:[entry]}
 return {store,s,dir,payload,target:path.join(dir,'Live.kryth')}
}
test('portable project round trip, deduplicated revisions, exact streamed media',async t=>{
 const {store,s,dir,payload,target}=await fixture(t)
 await store.remember(s)
 const next={...s,saved:s.saved+1,state:{...s.state,time:7}}
 await store.save(target,next)
 assert.ok((await fs.stat(target)).size<payload.length+2000)
 const fresh=await new Projects(path.join(dir,'fresh')).init()
 const loaded=await fresh.open(target)
 assert.deepEqual(loaded,[next,s])
 const key=loaded[0].files[0].hash
 assert.ok(Buffer.concat([await fresh.slice(key,0),await fresh.slice(key,chunkSize)]).equals(payload))
 await assert.rejects(fresh.slice(key,-5))
 await assert.rejects(fresh.slice('a'.repeat(64),0))
})
test('rejects damaged archives, external paths, malformed and executable metadata',async t=>{
 const {store,s,target}=await fixture(t)
 await store.save(target,s)
 const valid=await fs.readFile(target)
 for(const i of [1,9,33,valid.length-1]){
  const broken=Buffer.from(valid)
  broken[i]^=0xff
  await fs.writeFile(target,broken)
  await assert.rejects(store.open(target))
 }
 await fs.writeFile(target,valid.subarray(0,100))
 await assert.rejects(store.open(target))
 await fs.writeFile(target,Buffer.concat([valid,Buffer.from('x')]))
 await assert.rejects(store.open(target))
 for(const name of ['../leak.wav','..\\leak.wav','file:c.wav','payload.js','x\u0000y.wav']){
  assert.throws(()=>validate({...s,files:[{...s.files[0],name}]}))
 }
 assert.throws(()=>parse(Buffer.from('{"__proto__":{"bad":1}}')))
 assert.throws(()=>parse(Buffer.from('{"x":1e9999}')))
 assert.throws(()=>store.blob('..\\..'))
})
test('save failure preserves old project and recovery list is bounded',async t=>{
 const {store,s,target}=await fixture(t)
 await store.save(target,s)
 const before=await fs.readFile(target)
 await assert.rejects(store.save(target,{...s,files:[{...s.files[0],hash:'0'.repeat(64)}]}))
 assert.ok(before.equals(await fs.readFile(target)))
 for(let i=0;i<42;i++)await store.remember({...s,saved:s.saved+i})
 await store.compact()
 const versions=await store.history()
 assert.equal(versions.length,40)
 assert.equal(stamp(versions[0]),stamp({...s,saved:s.saved+41}))
})
test('only allow the studio frame, valid builtin names, dialog-mediated writes, explicit recovery',async t=>{
 const {dir,s,target}=await fixture(t)
 const webContents={mainFrame:{url:require('node:url').pathToFileURL(path.join(__dirname,'web','index.html')).href}}
 const win={webContents,on(){}}
 let send
 ipc({win,profile:path.join(dir,'ipc'),ipcMain:{handle:(_,fn)=>send=(op,arg)=>fn({sender:webContents,senderFrame:webContents.mainFrame},op,arg)},dialog:{
  showSaveDialog:async()=>({filePath:target}),
  showOpenDialog:async()=>({filePaths:[target]})
 }})
 await assert.rejects(send('builtin',{name:'../main.cjs'}))
 await assert.rejects(send('save',{project:s,kind:'save'}))
 const p=await send('builtin',{name:'Archiv.glb'})
 const saved=await send('save',{kind:'save',project:{...s,files:[p]}})
 assert.equal(saved.name,'Live.kryth')
 const opened=await send('open')
 assert.equal(opened.id,saved.id)
 await send('accept')
 const history=await send('history')
 const recovered=await send('recover',{key:history[0].key})
 assert.equal(recovered.files[0].hash,p.hash)
 assert.equal(await send('accept'),null)
 webContents.mainFrame.url='https://invalid.example'
 await assert.rejects(send('history'))
})
