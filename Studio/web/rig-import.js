import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js'
import {faceDriver,channel} from './rig-import-face.js'

const V=T.Vector3,Q=T.Quaternion
const point=o=>o.getWorldPosition(new V()),quaternion=o=>o.getWorldQuaternion(new Q())
const cap=x=>T.MathUtils.clamp(x,0,1)
const sides=['Left','Right']
const baseName=s=>s.split(/[\\/]/).at(-1).toLowerCase()
const keys=['Hips','Spine','Spine1','Spine2','Neck','Head',...sides.flatMap(s=>['Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot'].map(n=>s+n))]
const words=new Map(keys.map(k=>[k.toLowerCase(),k]))
for(const [n,k] of Object.entries({pelvis:'Hips',chest:'Spine2',upperchest:'Spine2',spine01:'Spine',spine02:'Spine1',spine03:'Spine2',neck01:'Neck',jbilcchips:'Hips'}))words.set(n,k)
for(const s of sides){
 const l=s[0].toLowerCase()
 for(const [alt,k] of Object.entries({upperarm:'Arm',lowerarm:'ForeArm',forearm:'ForeArm',hand:'Hand',wrist:'Hand',clavicle:'Shoulder',shoulder:'Shoulder',thigh:'UpLeg',upperleg:'UpLeg',lowerleg:'Leg',shin:'Leg',calf:'Leg',foot:'Foot'})){
  for(const name of [alt+l,l+alt,s.toLowerCase()+alt])words.set(name,s+k)
 }
}
function normalize(name=''){
 const cleaned=name.toLowerCase().replace(/^.*:|^mixamorig\d*|^j_bip_|^def[-_]/g,'').replace(/([a-z])_\d+$/,'$1').replace(/[^a-z0-9]/g,'')
 return words.get(cleaned)
}
function mapSkeleton(scene,parser){
 const bones={},bindings=new Map(),nodes=new Map(),meshes=[]
 scene.traverse(o=>{
  if(o.isBone){const key=normalize(o.name);if(key&&!bones[key])bones[key]=o}
  if(o.isMesh&&o.geometry.attributes.position)meshes.push(o)
  const src=parser?.associations.get(o)
  if(src?.nodes!=null)nodes.set(src.nodes,o)
  if(o.isLight||o.isCamera)o.visible=false
 })
 const ext=parser?.json.extensions||{},vrm=ext.VRM,vrm1=ext.VRMC_vrm
 const human=vrm?.humanoid?.humanBones||Object.entries(vrm1?.humanoid?.humanBones||{}).map(([bone,item])=>({...item,bone}))
 for(const {bone,node} of human){
  const key=normalize(bone),o=nodes.get(node)
  if(o&&key)bones[key]=o
 }
 function add(o,index,key,scale){
  if(!o?.morphTargetInfluences||index<0||index>=o.morphTargetInfluences.length)return
  if(!bindings.has(o))bindings.set(o,[])
  bindings.get(o).push([index,key,scale])
 }
 for(const group of vrm?.blendShapeMaster?.blendShapeGroups||[]){
  const key=channel(group.presetName)||channel(group.name)
  if(key)for(const b of group.binds||[])for(const o of meshes)if(parser.associations.get(o)?.meshes===b.mesh)add(o,b.index,key,b.weight/100)
 }
 for(const [name,data] of Object.entries(vrm1?.expressions?.preset||{})){
  const key=channel(name)
  if(key)for(const b of data.morphTargetBinds||[])nodes.get(b.node)?.traverse(o=>add(o,b.index,key,b.weight))
 }
 if(!meshes.length)throw Error('Das Modell enthält keine Geometrie. Für FBX bitte „With Skin“ verwenden.')
 return {bones,meshes,bindings,legacy:!!vrm}
}

// Only resolve attachments from the user-selected files and embedded data.
export async function loadRig(files,options={}){
 const input=Array.from(files),file=input.find(f=>/\.(glb|fbx|vrm)$/i.test(f.name))
 if(!file)throw Error('GLB, FBX oder VRM auswählen.')
 const manager=new T.LoadingManager(),urls=new Map(),created=new Set()
 for(const f of input)if(f!==file){
  const url=URL.createObjectURL(f)
  urls.set(baseName(f.name),url);created.add(url)
 }
 manager.setURLModifier(url=>{
  if(/^(blob:|data:image\/|data:application\/octet-stream)/i.test(url))return url
  const local=urls.get(baseName(decodeURIComponent(url)))
  if(!local)throw Error('Fehlende Textur oder Ressource „'+baseName(url)+'“. Bitte mit auswählen.')
  return local
 })
 try{
  const bytes=await file.arrayBuffer()
  if(/\.fbx$/i.test(file.name)){
   let started=false
   manager.onStart=()=>{started=true}
   const pending=new Promise(resolve=>manager.onLoad=resolve)
   const scene=new FBXLoader(manager).parse(bytes,'')
   if(started)await pending
   stripHelpers(scene)
   return prepareRig(scene,null,options)
  }
  const doc=await new GLTFLoader(manager).parseAsync(bytes,'')
  await recoverTextures(doc)
  return prepareRig(doc.scene,doc.parser,options)
 }finally{for(const url of created)URL.revokeObjectURL(url)}
}

// Blender may serialize the unweighted custom shape used to draw bones.
 // Only remove very large, low-resolution control spheres beside an actual
 // skinned body. Never touch standalone primitives on a bare model.
function stripHelpers(scene){
 scene.updateMatrixWorld(true)
 const controls=[],box=new T.Box3()
 scene.traverse(m=>{
  if(m.isSkinnedMesh)box.expandByObject(m,true)
  else if(m.isMesh&&/^Icosphere[._0-9]*$/i.test(m.name)&&m.geometry.attributes.position.count<=960)controls.push(m)
 })
 if(box.isEmpty())return
 const height=box.max.y-box.min.y
 for(const m of controls){
  const sphere=new T.Box3().setFromObject(m,true)
  if(sphere.min.y<box.min.y-height*.15&&sphere.max.y-sphere.min.y>height*.7)m.removeFromParent()
 }
}

export async function recoverTextures({parser,scene}){
 if(!parser)return
 const tasks=new Map()
 scene.traverse(o=>{
  if(!o.isMesh)return
  for(const mat of Array.isArray(o.material)?o.material:[o.material]){
   const def=parser.json.materials?.[parser.associations.get(mat)?.materials]
   const idx=def?.pbrMetallicRoughness?.baseColorTexture?.index
   const img=parser.json.images?.[parser.json.textures?.[idx]?.source]
   if(!mat.map&&img?.bufferView!=null&&!tasks.has(mat))tasks.set(mat,(async()=>{
    const bytes=await parser.getDependency('bufferView',img.bufferView)
    const bitmap=await createImageBitmap(new Blob([bytes],{type:img.mimeType}),{premultiplyAlpha:'none'})
    const map=new T.Texture(bitmap)
    map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true
    mat.map=map;mat.needsUpdate=true
   })())
  }
 })
 await Promise.all(tasks.values())
}

function measure(root,meshes){
 root.updateMatrixWorld(true)
 const data=[],bounds=new T.Box3()
 for(const m of meshes){
  const a=m.geometry.attributes.position
  bounds.expandByObject(m)
  const step=Math.max(1,Math.floor(a.count/9000))
  for(let i=0;i<a.count;i+=step)data.push(new V().fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld))
 }
 return {bounds,data}
}
function quantile(a,q,fallback){
 if(!a.length)return fallback
 a.sort((x,y)=>x-y)
 return a[Math.floor(q*(a.length-1))]
}

// Fit a standing humanoid in T or A pose using sampled cross sections.
// Every vertex receives normalized weights from its four nearest bone segments.
function autoSkin(root,meshes,samples){
 const bones={},links=[],joints={}
 function add(key,parent,x,y,z){
  const node=new T.Bone()
  node.name='KRYTH_'+key
  const p=joints[key]=new V(x,y,z)
  node.position.copy(p)
  if(parent)node.position.sub(joints[parent])
  ;(bones[parent]||root).add(node);bones[key]=node
  if(parent)links.push([parent,key])
 }
 const band=(y,t=.05)=>samples.filter(p=>Math.abs(p.y-y)<t)
 const half=quantile(band(1.11).map(p=>Math.abs(p.x)),.72,.15)
 const width=T.MathUtils.clamp(half,.12,.207)
 const head=band(1.61,.12).filter(p=>Math.abs(p.x)<.17)
 const neck=T.MathUtils.clamp(quantile(head.map(p=>p.y),.08,1.505),1.46,1.53)
 add('Hips',null,0,.94,0);add('Spine','Hips',0,1.073,0);add('Spine1','Spine',0,1.205,0);add('Spine2','Spine1',0,1.36,0)
 add('Neck','Spine2',0,neck,0);add('Head','Neck',0,1.575,0);add('Crown','Head',0,1.74,0)
 for(const side of sides){
  const s=side==='Left'?1:-1
  const outer=samples.filter(p=>p.x*s>.22&&p.y>.73&&p.y<1.53)
  const reach=quantile(outer.map(p=>s*p.x),.965,.58)
  const hand=outer.filter(p=>s*p.x>reach-.055)
  const hy=quantile(hand.map(p=>p.y),.4,1.1)
  const v=new V(s*(reach-width),hy-1.397,quantile(hand.map(p=>p.z),.5,.04)).normalize()
  const sh=new V(s*width,1.397,0)
  const joint=(key,prev,len)=>add(side+key,prev,...sh.clone().addScaledVector(v,len).toArray())
  add(side+'Shoulder','Spine2',.064*s,1.401,0)
  joint('Arm',side+'Shoulder',0);joint('ForeArm',side+'Arm',.303)
  joint('Hand',side+'ForeArm',.56);joint('Fingers',side+'Hand',.731)
  const leg=band(.48,.08).filter(p=>p.x*s>0)
  const knee=T.MathUtils.clamp(quantile(leg.map(p=>s*p.x),.5,.106),.073,.226)
  add(side+'UpLeg','Hips',s*.095,.921,0);add(side+'Leg',side+'UpLeg',s*knee,.505,.026)
  add(side+'Foot',side+'Leg',s*knee,.103,-.012);add(side+'Toes',side+'Foot',s*knee,.037,.14)
 }
 root.updateMatrixWorld(true)
 const names=Object.keys(bones)
 const segments=links.map(([a,b])=>({line:new T.Line3(joints[a],joints[b]),index:names.indexOf(a),
  weight:/Spine|Head/.test(a)?.76:1}))
 const skeleton=new T.Skeleton(Object.values(bones))
 const skinned=[]
 for(const m of meshes){
  const g=m.geometry.clone().applyMatrix4(m.matrixWorld)
  const pos=g.attributes.position
  const idx=new Uint16Array(pos.count*4),w=new Float32Array(pos.count*4)
  const p=new V(),q=new V()
  for(let i=0;i<pos.count;i++){
   p.fromBufferAttribute(pos,i)
   let sum=0
   for(let j=0;j<segments.length;j++){
    const {index,line,weight}=segments[j]
    const d=line.closestPointToPoint(p,true,q).distanceToSquared(p)*weight
    const score=1/(.0026+d)**3
    for(let k=i*4;k<i*4+4;k++)if(score>w[k]){
     for(let u=i*4+3;u>k;u--){w[u]=w[u-1];idx[u]=idx[u-1]}
     idx[k]=index;w[k]=score;break
    }
   }
   for(let j=0;j<4;j++)sum+=w[i*4+j]
   for(let j=0;j<4;j++)w[i*4+j]/=sum
  }
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(idx,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(w,4))
  const out=new T.SkinnedMesh(g,m.material)
  out.name=m.name
  out.morphTargetDictionary=m.morphTargetDictionary
  root.add(out);out.bind(skeleton)
  m.visible=false;skinned.push(out)
 }
 return {bones,meshes:skinned}
}

function physics(root,meshes,bones){
 const pointLocal=b=>root.worldToLocal(point(b))
 const capsules=[]
 for(const [key,a,b,radius] of [['Rumpf','Hips','Spine2',.158],['Kopf','Neck','Head',.11],...sides.flatMap(s=>[
  [s+'Arm',s+'Arm',s+'ForeArm',.057],[s+'ForeArm',s+'ForeArm',s+'Hand',.044],
  [s+'Thigh',s+'UpLeg',s+'Leg',.093],[s+'Shin',s+'Leg',s+'Foot',.063]])]){
  if(bones[a]&&bones[b])capsules.push({key,a,b,radius,line:new T.Line3()})
 }
 const parts=[]
 for(const m of meshes){
  const label=m.name+' '+(m.material?.name||'')
  const hair=/hair|haar|fringe|locks|ponytail/i.test(label)
  if(!hair&&!/skirt|dress|outfit|bottom|ribbon|shawl|robe|coat|cloth|mantle|cape|jacket|rock|kleid|tuch/i.test(label))continue
  const attr=m.geometry.attributes.position
  if(!attr||attr.count>180000)continue
  const rest=new Float32Array(attr.count*3),weight=new Float32Array(attr.count),phase=new Float32Array(attr.count)
  const v=new V(),toRoot=m.matrixWorld.clone(),back=new T.Matrix3().setFromMatrix4(toRoot.clone().invert())
  m.geometry.computeBoundingBox()
  const box=m.geometry.boundingBox.clone().applyMatrix4(toRoot),range=Math.max(.08,box.max.y-box.min.y)
  for(let i=0;i<attr.count;i++){
   v.fromBufferAttribute(attr,i);v.toArray(rest,i*3);v.applyMatrix4(toRoot)
   weight[i]=cap((box.max.y-v.y)/range-.1)**1.45
   phase[i]=v.x*19+v.y*6+v.z*11
  }
  parts.push({m,attr,rest,weight,phase,hair,back})
 }
 let lastT=0,vel=0,disp=0,prior=0
 return {capsules,parts,update(t,dt,sway,wind=0){
  for(const c of capsules)c.line.set(pointLocal(bones[c.a]),pointLocal(bones[c.b]))
  if(!parts.length)return
  const h=Math.min(.036,dt)
  if(Math.abs(lastT-t)>.25){vel=disp=0;prior=sway}
  vel+=(52*(sway-prior)-48*disp-9*vel)*h;disp+=vel*h;prior=sway;lastT=t
  const p=new V(),d=new V(),q=new V(),delta=new V(),original=new V()
  for(const part of parts){
   const {attr,rest,phase,weight,hair,back,m}=part
   const mat=new T.Matrix4().multiplyMatrices(root.matrixWorld.clone().invert(),m.matrixWorld)
   for(let i=0;i<attr.count;i++){
    const w=weight[i]
    if(w<.025)continue
    p.fromArray(rest,3*i)
    d.set((.006+wind*.021)*Math.sin(t*3.1+phase[i])-disp*(hair?.36:.2),0,-.008*Math.cos(t*2.6+phase[i])-Math.abs(wind)*.022).multiplyScalar(w)
    original.copy(p)
    if(m.isSkinnedMesh)m.applyBoneTransform(i,p)
    p.applyMatrix4(mat)
    for(const c of capsules){
     if(hair&&c.key==='Kopf')continue
     c.line.closestPointToPoint(p,true,q)
     const distance=delta.subVectors(p,q).length()
     if(distance>=c.radius+.011||distance<.0001)continue
     const correction=Math.min(.023,c.radius+.011-distance)*w
     d.addScaledVector(delta,correction/distance)
    }
    original.add(d.applyMatrix3(back));attr.setXYZ(i,original.x,original.y,original.z)
   }
   attr.needsUpdate=true
  }
 }}
}

export function prepareRig(scene,parser,options={}){
 const root=new T.Group(),adjust=new T.Group()
 root.add(adjust);adjust.add(scene)
 let {bones,meshes,bindings,legacy}=mapSkeleton(scene,parser)
 if(options.turn??legacy)adjust.rotation.y=Math.PI
 const raw=new T.Box3().setFromObject(root,true),size=raw.getSize(new V())
 if(!Number.isFinite(size.y)||size.y<=.00001)throw Error('Das Modell hat keine messbare Höhe.')
 const scale=1.77/size.y,centre=raw.getCenter(new V())
 adjust.scale.setScalar(scale)
 adjust.position.set(-centre.x*scale,-raw.min.y*scale,-centre.z*scale)
 root.updateMatrixWorld(true)
 const hasSkin=meshes.some(m=>m.isSkinnedMesh)
 const auto=!hasSkin||['Head','Hips','Spine','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand'].some(k=>!bones[k])
 if(auto){
  const samples=measure(root,meshes).data
  ;({bones,meshes}=autoSkin(root,meshes,samples))
  root.updateMatrixWorld(true)
 }
 const rest={}
 for(const [name,b] of Object.entries(bones))rest[name]={q:quaternion(b),p:point(b),local:b.quaternion.clone(),position:b.position.clone()}
 for(const m of meshes)m.frustumCulled=false
 const head=rest.Head.p.clone()
 let r=T.MathUtils.clamp((1.77-head.y)*.71,.105,.168)
 // If present, use actual eye and dental geometry rather than assuming
 // the skull joint is at the midpoint of the face.
 const eyes=new T.Box3(),teeth=new T.Box3()
 for(const mesh of meshes){
  const n=mesh.name+' '+mesh.material?.name
  const isEye=/eye|cornea|iris|auge/i.test(n)&&!/lash|brow|lid|glass/i.test(n)
  if(!isEye&&!/teeth|tooth|dental|zahn/i.test(n))continue
  const box=new T.Box3().setFromObject(mesh,true),sz=box.getSize(new V())
  if(sz.y<.122&&sz.x<.34)(isEye?eyes:teeth).union(box)
 }
 if(!eyes.isEmpty()){
  const eye=eyes.getCenter(new V())
  if(!teeth.isEmpty())r=T.MathUtils.clamp((eye.y-teeth.getCenter(new V()).y)/.52,.092,.17)
  head.y=eye.y-.09*r
  if(eyes.max.x-eyes.min.x>.08)head.x=eye.x
  head.z=eye.z-.735*r
 }else if(!teeth.isEmpty())head.y=teeth.getCenter(new V()).y+.43*r
 else head.y+=r*.28
 const face=faceDriver(root,meshes,head,r,bindings)
 const dynamic=physics(root,meshes,bones)
 const stats={auto,bones:Object.keys(bones).length,native:face.native.length,generated:face.generated.length,
  hair:dynamic.parts.filter(p=>p.hair).length,cloth:dynamic.parts.filter(p=>!p.hair).length,colliders:dynamic.capsules.length}
 function dispose(){
  root.removeFromParent()
  const garbage=new Set()
  root.traverse(o=>{
   if(!o.isMesh)return
   garbage.add(o.geometry)
   if(o.skeleton)garbage.add(o.skeleton)
   for(const mat of Array.isArray(o.material)?o.material:[o.material]){
    garbage.add(mat);for(const t of Object.values(mat))if(t?.isTexture)garbage.add(t)
   }
  })
  for(const obj of garbage)obj.dispose()
 }
 return {root,bones,rest,face,dynamic,stats,dispose}
}
