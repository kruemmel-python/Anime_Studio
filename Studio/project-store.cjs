// KRYTH/1: 8 byte signature, uint32 LE manifest length, 32 byte SHA-256,
// UTF-8 JSON, then unique binary objects in manifest order (no extracted paths).
const fs=require('node:fs/promises'),path=require('node:path')
const {createHash,randomUUID}=require('node:crypto')
const magic=Buffer.from('KRYTH\x00\x01\n'), headerLength=44
const maxManifest=32*1024**2,maxObject=2*1024**3,maxProject=8*1024**3
const chunkSize=4*1024**2, digest=/^[a-f0-9]{64}$/
const assetName=/^(?:(?:studios|cast)\/)?[A-Za-z0-9_-]+\.(?:glb|png|webp)$/
const userName=/^[^\/\\:\x00-\x1f]{1,240}\.(?:glb|vrm|fbx|png|jpe?g|webp|bin|wav|mp3)$/i
const sha=bytes=>createHash('sha256').update(bytes).digest()
const check=(condition,why='Beschädigte oder inkompatible Projektdatei')=>{if(!condition)throw Error(why)}
const encode=obj=>Buffer.from(JSON.stringify(obj),'utf8')
function dataOnly(obj,depth=0){
 check(depth<64)
 if(typeof obj==='number')check(Number.isFinite(obj))
 if(obj&&typeof obj==='object'){
  for(const key in obj){
   check(!['__proto__','prototype','constructor'].includes(key))
   dataOnly(obj[key],depth+1)
  }
 }
}
function parse(bytes){
 let obj
 try{obj=JSON.parse(bytes.toString('utf8'))}catch{throw Error('Ungültiger Projektindex')}
 dataOnly(obj)
 return obj
}
function validate(s){
 check(s?.version===1&&typeof s.id==='string'&&/^[a-f0-9-]{36}$/.test(s.id))
 check(typeof s.title==='string'&&s.title.length<=256&&Number.isSafeInteger(s.saved)&&s.saved>0)
 const p=s.state
 check(Array.isArray(p?.clips)&&p.clips.length<=4000&&typeof p.actor==='string'&&typeof p.room?.key==='string')
 check(typeof p.room.style==='string'&&Number.isFinite(p.time)&&p.time>=0)
 check(Array.isArray(s.files)&&s.files.length<=1024)
 let size=0,audio=0,analysis=0
 const builtins=new Set()
 for(const f of s.files){
  check(typeof f.name==='string'&&typeof f.hash==='string'&&digest.test(f.hash))
  check(Number.isSafeInteger(f.size)&&f.size>0&&f.size<=maxObject)
  size+=f.size
  if(f.role==='builtin'){
   check(assetName.test(f.name)&&!builtins.has(f.name))
   builtins.add(f.name)
  }else if(f.role==='motion'){
   check(/^clip(?:[0-9]|1[0-5])\.json$/.test(f.name)&&!builtins.has(f.name)&&f.size<=4*1024**2)
   builtins.add(f.name)
  }else if(f.role==='analysis'){
   check(f.name==='v3.json'&&f.size<=128*1024**2&&++analysis===1)
  }else{
   check(userName.test(f.name)&&Number.isSafeInteger(f.modified)&&f.modified>=0)
   if(f.role==='audio')check(/\.(mp3|wav)$/i.test(f.name)&&++audio===1)
   else check(f.role==='import')
  }
 }
 check(size<=maxProject&&analysis<=audio)
 return s
}
async function atomic(target,writer){
 const tmp=path.join(path.dirname(target),'.'+randomUUID()+'.tmp')
 const f=await fs.open(tmp,'wx')
 try{
  try{await writer(f);await f.sync()}finally{await f.close()}
  await fs.rename(tmp,target)
 }catch(e){await fs.unlink(tmp).catch(()=>{});throw e}
}
async function read(f,start,size){
 const buf=Buffer.allocUnsafe(size)
 let n=0
 while(n<size){
  const {bytesRead}=await f.read(buf,n,size-n,start+n)
  check(bytesRead>0,'Projektdatei ist unvollständig')
  n+=bytesRead
 }
 return buf
}
async function write(f,buf){
 let n=0
 while(n<buf.length){
  const {bytesWritten}=await f.write(buf,n,buf.length-n)
  check(bytesWritten>0,'Speichern fehlgeschlagen')
  n+=bytesWritten
 }
}
async function pump(source,dest,start,size){
 const h=createHash('sha256')
 for(let n=0;n<size;n+=chunkSize){
  const bytes=await read(source,start+n,Math.min(size-n,chunkSize))
  h.update(bytes)
  if(dest)await write(dest,bytes)
 }
 return h.digest('hex')
}
function collect(list){
 const entries=new Map()
 for(const s of list)for(const f of validate(s).files){
  check(!entries.has(f.hash)||entries.get(f.hash)===f.size)
  entries.set(f.hash,f.size)
 }
 return entries
}
const stamp=s=>s.saved+'-'+s.id
const resourceKey=s=>s.files.map(f=>f.hash).join(':')
class Projects {
 constructor(profile){
  this.root=path.join(profile,'projects-v1')
  this.blobs=path.join(this.root,'objects')
  this.states=path.join(this.root,'versions')
  this.transactions=new Map()
  this.pins=new Set()
 }
 async init(){
  for(const dir of [this.blobs,this.states])await fs.mkdir(dir,{recursive:true})
  // A crash cannot leave a partial version or archive visible.
  for(const file of await fs.readdir(this.blobs)){
   if(/^\.[0-9a-f-]{36}\.tmp$/.test(file))await fs.unlink(path.join(this.blobs,file)).catch(()=>{})
  }
  return this
 }
 blob(hash){check(typeof hash==='string'&&digest.test(hash));return path.join(this.blobs,hash)}
 async start(size){
  check(this.transactions.size<8&&Number.isSafeInteger(size)&&size>0&&size<=maxObject,'Dateigröße nicht unterstützt')
  const id=randomUUID(),tmp=path.join(this.blobs,'.'+id+'.tmp')
  this.transactions.set(id,{size,tmp,written:0,file:await fs.open(tmp,'wx'),sha:createHash('sha256')})
  return id
 }
 async abort(id){
  const tx=this.transactions.get(id)
  if(!tx)return
  this.transactions.delete(id)
  await tx.file.close().catch(()=>{})
  await fs.unlink(tx.tmp).catch(()=>{})
 }
 async append(id,data){
  const tx=this.transactions.get(id)
  check(tx&&data instanceof Uint8Array&&data.length&&data.length<=chunkSize&&tx.written+data.length<=tx.size)
  await write(tx.file,data)
  tx.sha.update(data)
  tx.written+=data.length
  if(tx.written!==tx.size)return null
  const hash=tx.sha.digest('hex')
  await tx.file.sync()
  await tx.file.close()
  await fs.rename(tx.tmp,this.blob(hash))
  this.transactions.delete(id)
  this.pins.add(hash)
  return hash
 }
 async addFile(src){
  const f=await fs.open(src,'r')
  let id
  try{
   const {size}=await f.stat()
   id=await this.start(size)
   let hash
   for(let n=0;n<size;n+=chunkSize)hash=await this.append(id,await read(f,n,Math.min(chunkSize,size-n)))
   return {size,hash}
  }finally{await f.close();if(id)await this.abort(id)}
 }
 async slice(hash,offset){
  check(this.pins.has(hash)&&Number.isSafeInteger(offset)&&offset>=0)
  const f=await fs.open(this.blob(hash),'r')
  try{
   const {size}=await f.stat()
   check(offset<size)
   return await read(f,offset,Math.min(chunkSize,size-offset))
  }finally{await f.close()}
 }
 async history(){
  const files=(await fs.readdir(this.states)).filter(n=>/^\d{13}-[a-f0-9-]{36}\.json$/.test(n)).sort().reverse()
  const entries=[]
  for(const file of files){
   try{
    const s=validate(parse(await fs.readFile(path.join(this.states,file))))
    if(file===stamp(s)+'.json')entries.push(s)
   }catch{/* skip unreadable recovery points */}
  }
  return entries
 }
 async remember(s){
  const bytes=encode(validate(s))
  check(bytes.length<=maxManifest,'Projektindex zu groß')
  await atomic(path.join(this.states,stamp(s)+'.json'),f=>write(f,bytes))
  for(const file of s.files)this.pins.add(file.hash)
 }
 async compact(){
  const versions=await this.history(),keep=new Set(this.pins)
  for(const [i,s] of versions.entries()){
   if(i<40){for(const f of s.files)keep.add(f.hash)}
   else await fs.unlink(path.join(this.states,stamp(s)+'.json'))
  }
  for(const hash of await fs.readdir(this.blobs)){
   if(digest.test(hash)&&!keep.has(hash))await fs.unlink(this.blob(hash))
  }
 }
 async save(target,s){
  validate(s)
  dataOnly(s)
  // Never ship unrelated media, even after the user swaps the song.
  const prev=(await this.history()).filter(v=>v.id===s.id&&resourceKey(v)===resourceKey(s)).slice(0,9)
  let manifest=encode([s,...prev])
  while(manifest.length>maxManifest&&prev.length){prev.pop();manifest=encode([s,...prev])}
  check(manifest.length<=maxManifest,'Projektindex zu groß')
  const header=Buffer.alloc(headerLength)
  magic.copy(header);header.writeUInt32LE(manifest.length,8);sha(manifest).copy(header,12)
  await atomic(target,async f=>{
   await write(f,header);await write(f,manifest)
   for(const [hash,size] of collect([s])){
    const input=await fs.open(this.blob(hash),'r')
    try{
     check((await pump(input,f,0,size))===hash,'Lokale Projektressource beschädigt')
    }finally{await input.close()}
   }
  })
 }
 async open(source){
  const f=await fs.open(source,'r')
  try{
   const {size}=await f.stat()
   check(size>headerLength&&size<=maxProject+maxManifest+headerLength)
   const head=await read(f,0,headerLength)
   check(head.subarray(0,8).equals(magic),'Keine unterstützte KRYTH-Datei')
   const n=head.readUInt32LE(8)
   check(n>0&&n<=maxManifest&&n+headerLength<=size)
   const bytes=await read(f,headerLength,n)
   check(sha(bytes).equals(head.subarray(12)),'Projektindex beschädigt')
   const list=parse(bytes)
   check(Array.isArray(list)&&list.length>=1&&list.length<=10)
   const entries=collect(list)
   check(list.every(v=>v.id===list[0].id&&resourceKey(v)===resourceKey(list[0])))
   let cursor=headerLength+n
   check(cursor+[...entries.values()].reduce((a,b)=>a+b,0)===size)
   for(const [hash,length] of entries){
    await atomic(this.blob(hash),async out=>{
     check(await pump(f,out,cursor,length)===hash,'Ressource im Projekt beschädigt')
    })
    cursor+=length
   }
   for(const obj of list)for(const file of obj.files)this.pins.add(file.hash)
   return list
  }finally{await f.close()}
 }
}
module.exports={Projects,validate,stamp,assetName,chunkSize,parse}
