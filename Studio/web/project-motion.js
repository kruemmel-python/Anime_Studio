import ready from './breakdance-data.js'
import catalog from './motions/catalog.js'

// Projects carry pose samples only. Module names always come from the installed catalog.
const library=new Map(catalog.map(c=>[c.id,c]))
const packaged=new Map()
const joints=Object.keys(ready.bind)
let installed=new Map()
export let motionRevision=0
export function installMotions(next){
 const prior=installed
 installed=next
 motionRevision++
 return prior
}
export function clipKeys(clips){
 return new Set(clips.filter(c=>library.has(c.id)).map(c=>library.get(c.id).source||c.id))
}
export async function motionData(id){
 const def=library.get(id)
 if(!def||def.source)throw Error('Unbekannter Bewegungsclip')
 if(installed.has(id))return installed.get(id).data
 return id==='clip1'?ready:(await import('./motions/'+def.id+'.js')).default
}
export async function motionFile(id){
 if(installed.has(id))return installed.get(id).file
 if(!packaged.has(id))packaged.set(id,new File([JSON.stringify(await motionData(id))],id+'.json',{type:'application/json',lastModified:1}))
 return packaged.get(id)
}
export async function readMotion(file,target){
 const id=file.name.replace(/\.json$/,'')
 const def=library.get(id)
 function check(ok){if(!ok)throw Error('Ungültige Bewegungsdaten')}
 check(def&&!def.source&&file.name===id+'.json'&&!target.has(id)&&file.size<=4*1024**2)
 const data=JSON.parse(await file.text())
 const fields=(v,n)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===n
 const vector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=100)
 check(fields(data,3)&&data.fps===30&&Array.isArray(data.frames)&&data.frames.length===Math.round(def.duration*30)+1)
 check(fields(data.bind,joints.length)&&joints.every(k=>vector(data.bind[k],3)))
 for(const f of data.frames){
  check(fields(f,3)&&vector(f.root,3)&&Array.isArray(f.feet)&&f.feet.length===2&&f.feet.every(v=>vector(v,3)))
  check(fields(f.pose,joints.length)&&joints.every(k=>vector(f.pose[k],4)&&Math.abs(Math.hypot(...f.pose[k])-1)<.001))
 }
 // The ready pose has a distinct leg solver selected by object identity.
 if(id==='clip1')check(JSON.stringify(data)===JSON.stringify(ready))
 target.set(id,{file,data:id==='clip1'?ready:data})
}
