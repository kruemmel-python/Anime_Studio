import {design,creatorId} from './creator/model.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {cast} from './cast.js'

const V=T.Vector3, M=T.Matrix4, Q=T.Quaternion, clamp=T.MathUtils.clamp
// Measured in bind space (mm): chest bone, collar x/y/z, neck radius,
// front clearance at the collar and then every 30 mm down the garment.
const profiles={
 varek:['spine',0,1668,0,105,95,101,135,150,173,165,146,139,126,112],
 veyra:['chest',0,1660,0,86,75,95,107,125,133,142,146,143,134,124],
 phoenix:['chest',18,1760,-56,99,26,68,150,206,233,241,241,229,199,151],
 onyx:['spine_03',0,1510,-38,90,73,90,101,123,136,140,132,129,130,130],
 civil:['spine_03',0,1650,-57,91,26,53,79,118,136,145,147,141,137,135],
 east:['mixamorigSpine2_51',21,1450,-52,75,53,76,97,111,125,128,128,125,123,118],
 thai:['mixamorigSpine2',0,1450,-16,82,104,111,123,152,160,157,154,152,155,145],
 orange:['mixamorigSpine2',0,1450,-5,83,98,118,130,149,160,158,161,154,149,147],
 business:['Spine2',0,1530,0,78,72,78,93,104,117,131,140,145,144,135],
 female3d:['Spine2',0,1360,-22,72,28,44,57,79,110,125,126,124,111,110],
 western:['Spine2',0,1540,8,90,132,142,156,163,173,177,177,176,175,172]
}
export const selected=()=>document.getElementById('character')?.value||'varek'
const inventory=new Map()
export const worn=id=>inventory.get(id)
export const defaults={length:185,gap:5,size:115,motion:85,metal:'gold'}
const limits={length:[100,265],gap:[-30,65],size:[50,220],motion:[0,150]}
export const valid=id=>creatorId(id)||Object.hasOwn(profiles,id)||/^\d+$/.test(id)&&!!cast[id]
function settings(raw){
 const s={...defaults}
 for(const [k,[a,b]] of Object.entries(limits))if(Number.isFinite(raw?.[k]))s[k]=clamp(raw[k],a,b)
 if(['gold','silver','black'].includes(raw?.metal))s.metal=raw.metal
 return s
}
function guestProfile(id,actor){
 const entry=cast[id],unit=actor.scale.x/250
 const y=(300-entry[3])*unit,cz=entry[4]*unit,rx=.145
 const depth=Array(10).fill(cz+.09),p=new V()
 actor.traverse(m=>{
  if(!m.isSkinnedMesh)return
  const attr=m.geometry.attributes.position
  for(let i=0;i<attr.count;i++){
   p.fromBufferAttribute(attr,i).multiplyScalar(actor.scale.x)
   const j=Math.round((y-p.y)/.03)
   if(Math.abs(p.x)<rx&&j>=0&&j<10)depth[j]=Math.max(depth[j],p.z+.009)
  }
 })
 return [null,0,y*1000,cz*1000,rx*1000,...depth.map(z=>z*1000)]
}
function bind(actor,id){
 const p=design(id),b=p?.bust*.63
 const [name,x,y,z,r,...surface]=p?['Spine2',0,1470,0,72,65,89,109,117+b*.35,116+b*.78,116+b,110+b,105+b*.52,98,94]:profiles[id]||guestProfile(id,actor)
 const bone=name?actor.getObjectByName(name):actor
 let inverse
 if(name)actor.traverse(o=>{
  if(!o.isSkinnedMesh||inverse)return
  const i=o.skeleton.bones.indexOf(bone)
  if(i>=0)inverse=o.skeleton.boneInverses[i]
 })
 if(!bone||name&&!inverse)return null
 const depth=d=>{
  const u=clamp(d/.03,0,surface.length-1),k=Math.min(surface.length-2,Math.floor(u))
  return T.MathUtils.lerp(surface[k],surface[k+1],u-k)*.001
 }
 return {actor,bone,inverse,x:x*.001,y:y*.001,z:z*.001,r:r*.001,depth}
}
function jewelry(pendant){
 const root=new T.Group(),hanger=new T.Group()
 root.name='KRYTH · Halskette'
 const metal=new T.MeshStandardMaterial({roughness:.31,metalness:.46})
 const links=new T.InstancedMesh(new T.TorusGeometry(.0034,.00105,6,12),metal,240)
 links.frustumCulled=false;links.instanceMatrix.setUsage(T.DynamicDrawUsage)
 const ring=new T.Mesh(new T.TorusGeometry(.005,.0015,8,22),metal)
 const bail=new T.Mesh(new T.TorusGeometry(.004,.0014,8,18),metal)
 bail.rotation.y=Math.PI/2;bail.position.y=-.006
 hanger.add(pendant,ring,bail);root.add(hanger,links)
 const geo=pendant.geometry
 geo.computeBoundingBox()
 const bounds=geo.boundingBox,dim=bounds.getSize(new V())
 if(![dim.x,dim.y,dim.z].every(n=>Number.isFinite(n)&&n>0))throw Error('Das Medaillon hat keine gültigen Maße.')
 const pos=new V(),velocity=new V(),frame=new M(),inv=new M(),prior=new V()
 const bindings=new WeakMap()
 let previous,last,offlineMode,tilt=0,spin=0
 function paint(scene,actor,id,s,t,dt,offline){
  if(!actor)return
  if(!bindings.has(actor))bindings.set(actor,bind(actor,id))
  const binding=bindings.get(actor)
  if(!binding)return
  if(previous?.deref()!==actor){last=undefined;previous=new WeakRef(actor)}
  const {bone,inverse,x,y,z,r,depth}=binding
  bone.updateWorldMatrix(true,false)
  if(inverse)frame.multiplyMatrices(bone.matrixWorld,inverse)
  else frame.makeRotationFromQuaternion(actor.getWorldQuaternion(new Q())).setPosition(actor.getWorldPosition(new V()))
  inv.copy(frame).invert()
  const origin=new V(x,y,z).applyMatrix4(frame)
  const length=s.length*.001,gap=s.gap*.001,scale=s.size*.01,arm=.01+dim.y*scale/2
  const rest=new V(x,y-length,depth(length)+gap+.008)
  const target=rest.clone().applyMatrix4(frame)
  const reset=last===undefined||offlineMode!==offline||Math.abs(t-last)>.22||t<last-.001||prior.distanceTo(origin)>.32||dt>.125
  const gain=s.motion*.01
  if(reset||!gain){pos.copy(target);velocity.set(0,0,0);tilt=spin=0}
  const elapsed=reset||!gain?0:clamp(dt,0,.1)
  last=t;offlineMode=offline;prior.copy(origin)
  // Damped, gravity-driven pendant. Integrate in world space so acceleration
  // of the shoulders produces lag even during a rotation in place.
  const steps=Math.ceil(elapsed*120),h=elapsed/Math.max(1,steps)
  const local=new V(),gravity=new V(0,-1,0).transformDirection(inv)
  const force=new V(),old=new V()
  for(let j=0;j<steps;j++){
   old.copy(pos)
   local.copy(pos).applyMatrix4(inv)
   const lateral=local.x-x
   const lift=Math.min(.035,lateral*lateral/(2*length))
   const floor=depth(length-lift)+gap+.008
   force.set(x+gravity.x*length*.55*gain,y-length+lift,floor+Math.max(0,gravity.z)*.07*gain).applyMatrix4(frame)
   velocity.addScaledVector(force.sub(pos),h*(9.81/length+34)/Math.max(.35,gain))
   velocity.multiplyScalar(Math.exp(-h*(7.5-2*gain)))
   pos.addScaledVector(velocity,h)
   local.copy(pos).applyMatrix4(inv)
   local.x=clamp(local.x,x-.085*gain,x+.085*gain)
   local.y=clamp(local.y,y-length+lift-.003,y-length+lift+.018*gain)
   const surface=depth(y-local.y)+gap+.008
   local.z=clamp(local.z,surface,surface+.085*gain)
   pos.copy(local).applyMatrix4(frame)
   velocity.subVectors(pos,old).multiplyScalar(1/h).clampLength(0,2.4)
  }
  local.copy(pos).applyMatrix4(inv)
  const d=y-local.y,dx=local.x-x,free=Math.max(0,local.z-depth(d)-gap-.008)
  tilt=T.MathUtils.damp(tilt,Math.atan2(dx,length),14,elapsed)
  spin=T.MathUtils.damp(spin,clamp(-dx*3.2,-.37,.37),10,elapsed)
  const slope=Math.atan2(depth(d+arm)-depth(d),arm)
  hanger.rotation.set(-clamp(slope,-.42,.65)+free*1.6,spin,tilt,'ZXY')
  // Keep the entire back of the pendant ahead of the chest profile.
  const clearance=dim.z*scale+Math.abs(Math.sin(spin))*dim.x*scale/2+.003
  for(const a of [0,arm,arm*2]){
   local.z=Math.max(local.z,depth(d+a)+gap+clearance+Math.sin(hanger.rotation.x)*a)
  }
  hanger.position.copy(local)
  pendant.scale.setScalar(scale)
  pendant.position.set(-(bounds.min.x+bounds.max.x)*scale/2,-.009-bounds.max.y*scale,0)
  metal.color.set(({gold:0xffc15c,silver:0xc9d8e6,black:0x444051})[s.metal])
  const curve=[local.clone()]
  function side(sign){
   const pts=[]
   for(let j=1;j<=9;j++){
    const u=j/9,k=1-u,drop=d*k
    const sway=dx*k+.12*length*(Math.sin(tilt)-dx/length)*Math.sin(Math.PI*u)
    pts.push(new V(x+sign*r*.89*Math.pow(u,.82)+sway,y-drop,
     depth(drop)+gap+.004+(local.z-depth(d)-gap-.004)*k*k))
   }
   pts.push(new V(x+sign*r,y+.007,z+.017),new V(x+sign*r*.86,y+.016,z-.052))
   return pts
  }
  curve.push(...side(1),new V(x,y+.019,z-r*1.1),...side(-1).reverse(),local.clone())
  const path=new T.CatmullRomCurve3(curve)
  const count=Math.min(240,Math.max(32,Math.round(path.getLength()/.013)*2))
  const transform=new M(),axis=new V(0,1,0),q=new Q(),twist=new Q(),unit=new V(1,1.42,1)
  for(let i=0;i<count;i++){
   const u=i/count,p=path.getPointAt(u),tangent=path.getTangentAt(u)
   q.setFromUnitVectors(axis,tangent).multiply(twist.setFromAxisAngle(axis,i%2?1.12:-.35))
   links.setMatrixAt(i,transform.compose(p,q,unit))
  }
  links.count=count;links.instanceMatrix.needsUpdate=true
  root.matrixAutoUpdate=false;root.matrix.multiplyMatrices(inv.copy(scene.matrixWorld).invert(),frame)
  root.matrixWorldNeedsUpdate=true;scene.add(root)
  return ()=>root.removeFromParent()
 }
 function dispose(){
  root.removeFromParent()
  root.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.map?.image?.close?.();o.material.map?.dispose();o.material.dispose()}})
  links.dispose()
 }
 return {paint,dispose}
}
// The generator uses concentric rings and three extra bevel rings.
// Keep the bevel and UV seam, sample fewer vertices for stage distances.
function stageGeometry(source){
 const {position,uv,normal}=source.attributes
 const rings=(Math.sqrt(position.count+7)-3)/2
 if(!Number.isInteger(rings)||rings<48||!uv||!normal)return source
 const step=rings%4===0?4:2,n=4*rings/step
 const vertices=[],coords=[],normals=[],faces=[]
 function copy(i){
  vertices.push(position.getX(i),position.getY(i),position.getZ(i))
  coords.push(uv.getX(i),uv.getY(i))
  normals.push(normal.getX(i),normal.getY(i),normal.getZ(i))
 }
 copy(0)
 let prev=0
 for(let row=1;row<=rings+3;row++){
  if(row<=rings&&row%step)continue
  const start=vertices.length/3
  for(let i=0;i<n;i++){
   copy(1+(row-1)*rings*4+i*step)
   const k=(i+1)%n
   faces.push(prev?prev+i:0,start+i,start+k)
   if(prev)faces.push(prev+i,start+k,prev+k)
  }
  prev=start
 }
 const center=vertices.length/3
 copy(position.count-1)
 for(let i=0;i<n;i++)faces.push(prev+i,center,prev+(i+1)%n)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
 g.setIndex(faces)
 source.dispose()
 return g
}
export async function makeNecklace(file,opts){
 if(!file||file.size>48*1024**2)throw Error('Bitte eine Medaillon-GLB bis 48 MB wählen.')
 const buf=await file.arrayBuffer(),dv=new DataView(buf)
 if(buf.byteLength<20||dv.getUint32(0,true)!==0x46546c67)throw Error('Bitte eine GLB aus dem Medaillon-Generator wählen.')
 const n=dv.getUint32(12,true)
 if(n>1024*1024||n+20>buf.byteLength)throw Error('Ungültiger GLB-Kopf.')
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,n)))
 if(json.meshes?.length!==1||json.nodes?.length!==1||json.meshes[0].primitives.length!==1||
   json.nodes[0].name!=='KRYTH Medaillon'||[...(json.images||[]),...(json.buffers||[])].some(a=>a.uri!=null))
  throw Error('Bitte eine mit KRYTH erstellte Medaillon-GLB verwenden.')
 const {scene}=await new GLTFLoader().parseAsync(buf,'')
 const mesh=scene.children[0]
 if(!mesh?.isMesh)throw Error('Medaillon fehlt.')
 mesh.geometry=stageGeometry(mesh.geometry)
 const map=mesh.material.map
 if(map?.image?.width>512){
  const original=map.image
  map.image=await createImageBitmap(original,{resizeWidth:512,resizeQuality:'high',colorSpaceConversion:'none'})
  original.close?.()
  map.needsUpdate=true
 }
 return {...jewelry(mesh),file,settings:settings(opts)}
}
export function equip(id,part){
 inventory.get(id)?.dispose()
 if(part)inventory.set(id,part)
 else inventory.delete(id)
}
export function paintNecklace(scene,actor,t,dt,offline,solo){
 const id=solo?'thai':selected()
 return inventory.get(id)?.paint(scene,actor,id,inventory.get(id).settings,t,dt,offline)
}
export function jewelrySnapshot(){
 return [...inventory].map(([id,e])=>({id,settings:{...e.settings},name:'KRYTH-Halskette-'+id+'.glb',stamp:e.file.lastModified}))
}
export function jewelryFile(id){return inventory.get(id)?.file}
export async function prepareNecklaces(list=[],files){
 if(!Array.isArray(list)||list.length>128)throw Error('Ungültige Halskettenliste.')
 const ready=new Map()
 try{
  for(const item of list){
   if(typeof item.id!=='string'||!valid(item.id)||ready.has(item.id)||item.name!=='KRYTH-Halskette-'+item.id+'.glb')throw Error('Ungültige Halskette im Projekt.')
   const i=files.findLastIndex(f=>f.name===item.name)
   if(i<0)throw Error('Medaillon fehlt im Projekt.')
   ready.set(item.id,await makeNecklace(files.splice(i,1)[0],item.settings))
  }
 }catch(e){for(const v of ready.values())v.dispose();throw e}
 return apply=>{
  if(apply){for(const v of inventory.values())v.dispose();inventory.clear();for(const [id,e] of ready)inventory.set(id,e)}
  else for(const v of ready.values())v.dispose()
 }
}
