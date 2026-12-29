const fs=require('node:fs/promises'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const shapes=new Set(['MBP','SZ','I','AA','E','U','O'])
function valid(entry,forced){
 const grid=entry?.rhythm
 if(grid!=null&&!(Number.isFinite(grid.period)&&grid.period>=37&&grid.period<=93&&
  Array.isArray(grid.offsets)&&grid.offsets.length>=2&&grid.offsets.every(Number.isFinite)))return false
 return entry&&typeof entry.music==='boolean'&&Number.isSafeInteger(entry.samples)&&entry.samples>0&&
  Array.isArray(entry.blocks)&&entry.blocks.length===Math.ceil(entry.samples/(224*1024))&&
  entry.blocks.every(b=>b===null?!forced&&!entry.music:Array.isArray(b)&&b.length===224&&
   b.every(f=>Array.isArray(f)&&((f.length===2&&f[0]===0&&f[1]==='MBP')||
    (f.length===12&&Number.isFinite(f[2])&&f[2]>=0&&f.slice(3).every(n=>Number.isInteger(n)&&n>=0&&n<=255)))&&Number.isFinite(f[0])&&f[0]>=0&&shapes.has(f[1])))
}
module.exports=function register(ipc,profile){
 const dir=path.join(profile,'wav-cache','v3')
 ipc.handle('wav-cache',async(_,key,value)=>{
  if(typeof key!=='string'||!/^(auto|vocals)-[0-9a-f]{64}$/.test(key))throw Error('Ungültiger Schlüssel')
  const target=path.join(dir,key+'.json'),forced=key.startsWith('vocals-')
  if(value===undefined){
   try{
    const entry=JSON.parse(await fs.readFile(target,'utf8'))
    return valid(entry,forced)?entry:null
   }catch{return null}
  }
  if(!valid(value,forced))throw Error('Unvollständige WAV-Analyse')
  await fs.mkdir(dir,{recursive:true})
  const tmp=target+'.'+randomUUID()+'.tmp'
  try{
   await fs.writeFile(tmp,JSON.stringify(value),{flag:'wx'})
   await fs.rename(tmp,target)
  }finally{await fs.unlink(tmp).catch(()=>{})}
  return true
 })
}
