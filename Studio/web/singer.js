import {breakdance} from './breakdance.js'
import * as T from 'three'
const V=T.Vector3,Q=T.Quaternion
const point=b=>b.getWorldPosition(new V())
const rotation=b=>b.getWorldQuaternion(new Q())
const xyz=(x,y,z)=>new Q().setFromEuler(new T.Euler(x,y,z,'YXZ'))

// A head-worn stage microphone leaves both hands free during choreography.
function headset(head,actor){
 const holder=new T.Group()
 const [x,y,z]=actor.mouth
 holder.position.set(x,y,z)
 holder.name='VocalHeadset'
 const metal=new T.MeshStandardMaterial({color:0x20232b,metalness:.55,roughness:.36})
 const foam=new T.MeshStandardMaterial({color:0x111217,roughness:.8})
 const brass=new T.MeshStandardMaterial({color:0xe9bc78,metalness:.5})
 function put(geometry,material,x,y,z){
  const mesh=new T.Mesh(geometry,material)
  mesh.position.set(x,y,z);holder.add(mesh)
  return mesh
 }
 const curve=new T.CatmullRomCurve3([[-.089,.046,-.108],[-.091,.02,-.074],[-.078,.006,-.025],[-.056,-.004,.003],[-.032,-.005,.023]].map(p=>new V(...p)))
 put(new T.TubeGeometry(curve,24,.0026,10,false),metal,0,0,0)
 put(new T.SphereGeometry(.014,20,12),metal,-.089,.046,-.108).scale.set(.54,1.3,1)
 put(new T.SphereGeometry(.0085,18,12),foam,-.031,-.005,.023).scale.x=1.38
 put(new T.SphereGeometry(.006,14,10),brass,-.042,-.005,.016)
 head.attach(holder)
 return holder
}

export function createSinger(model,id,actor){
 const east=id==='east',civil=id==='civil'
 const byName=new Map(),glasses=[]
 model.traverse(o=>{
  if(o.isBone)byName.set(o.name.replace(/^mixamorig:?/,'').replace(/_[0-9]+$/g,n=>east?'':n),o)
  if(o.isMesh)o.frustumCulled=false
  if(o.isMesh&&/glasses/i.test(o.name))glasses.push(o)
  if(o.isMesh&&id==='thai'&&!/glasses/i.test(o.name)){
   o.material=o.material.clone()
   o.material.transparent=false;o.material.depthWrite=true
   o.material.alphaTest=/hair/i.test(o.name)?.4:0
  }
  if(o.isMesh&&id==='female3d'){
   const mat=o.material,n=mat.name
   if(n.startsWith('Cornea'))o.visible=false
   if(n.startsWith('Eye_')){
    mat.roughness=.26
    mat.map.repeat.set(.81,.81);mat.map.offset.set(.095,.095)
   }
   if(/Eyelash|Transparency/.test(n)){
    mat.transparent=false;mat.alphaTest=.32;mat.depthWrite=true;mat.side=T.DoubleSide
    mat.color.setHex(n==='Eyelash'?0x201211:0x59302a)
   }
   if(/Skin_|Nails/.test(n))mat.color.setHex(0xffc7aa)
   if(n==='Breast_Panels'||n==='Waista_')mat.color.setHex(0x631832)
   if(n==='Tongue')mat.color.setHex(0xa65252)
  }
  if(o.isMesh&&id==='business'){
   if(o.material.name.includes('Lower_Teeth')){
    // The exported jaw target on the lower dental arch has no translation.
    const delta=o.geometry.morphAttributes.position[o.morphTargetDictionary.jawOpen]
    for(let i=0;i<delta.count;i++)delta.setXYZ(i,0,-.029,-.006)
   }
   if(o.material.name.includes('Teeth'))o.material.color.setHex(0xb9a797)
   if(o.material.name.includes('Tongue'))o.material.color.setHex(0xa65252)
  }
 })
 function find(name,alt){
  const bone=byName.get(civil?alt:name)
  if(!bone)throw Error('Knochen fehlt: '+id+' '+name)
  return bone
 }
 model.updateMatrixWorld(true)
 const hips=find('Hips','pelvis'),head=find('Head','head'),neck=find('Neck','neck_01')
 const spine=['Spine','Spine1','Spine2'].map((name,i)=>find(name,'spine_0'+(i+1)))
 const home=hips.position.clone(),base=rotation(hips.parent).invert()
 const scale=hips.parent.getWorldScale(new V()).x
 const bones=new Map()
 function joint(b){
  const bind=b.quaternion.clone(),parent=rotation(b.parent),inv=parent.clone().invert()
  bones.set(b,bind)
  return q=>b.quaternion.copy(inv).multiply(q).multiply(parent).multiply(bind)
 }
 const twist=joint(hips),bend=spine.map(joint),turnHead=joint(head),turnNeck=joint(neck)
 const mic=headset(head,actor)
 const limbs=[1,-1].map(s=>{
  const side=s===1?'Left':'Right',suffix=s===1?'_l':'_r'
  const get=(name,alt)=>find(side+name,alt+suffix)
  const arm=get('Arm','upperarm'),elbow=get('ForeArm','lowerarm'),hand=get('Hand','hand')
  const thigh=get('UpLeg','thigh'),knee=get('Leg','calf'),foot=get('Foot','foot')
  const anchor=point(foot),orientation=rotation(foot)
  const a=point(thigh).distanceTo(point(knee)),b=point(knee).distanceTo(anchor)
  const rest=point(elbow).sub(point(arm))
  const angle=Math.atan2(rest.y,Math.abs(rest.x))
  const relax=angle+1.32
  const hinge=new V(Math.sin(angle),-s*Math.cos(angle),0).normalize()
  const fingers=[]
  for(const [name,b] of byName){
   const match=name.match(/^(Left|Right)Hand(Index|Middle|Ring|Pinky)([123])$/)
   if(match?.[1]===side)fingers.push([joint(b),Number(match[3])])
  }
  const shoulder=joint(arm),forearm=joint(elbow),wrist=joint(hand)
  for(const o of [thigh,knee,foot])bones.set(o,o.quaternion.clone())
  function aim(bone,end,goal){
   const q=new Q().setFromUnitVectors(point(end).sub(point(bone)).normalize(),goal.clone().sub(point(bone)).normalize())
   bone.quaternion.copy(rotation(bone.parent).invert().multiply(q).multiply(rotation(bone)))
  }
  function plant(lift){
   const start=point(thigh),goal=anchor.clone()
   goal.y+=lift
   const axis=goal.clone().sub(start),d=Math.min(a+b-.00001,Math.max(.001,axis.length()))
   axis.normalize()
   const along=(a*a-b*b+d*d)/(2*d)
   const pole=new V(.12*s,0,1)
   pole.addScaledVector(axis,-pole.dot(axis)).normalize()
   aim(thigh,knee,start.addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along))))
   aim(knee,foot,goal)
   foot.quaternion.copy(rotation(foot.parent).invert().multiply(orientation))
  }
  return {s,fingers,relax,hinge,shoulder,forearm,wrist,plant}
 })
 const clip=breakdance(model,id)
 const tracks=clip.tracks.map(track=>{
  const [name,key]=track.name.split('.'),bone=model.getObjectByName(name)
  return {bone,key,rest:bone[key].clone(),target:bone[key].clone(),sample:track.createInterpolant()}
 })
 let time=0,weight=0
 let phase=0,amount=0
 const neutral=new Q()
 return (q,x,mode,signal,dt)=>{
  const sing=mode==='Sing',dance=mode==='Groove'
  const [bpm,swing,punch,nod]=({Rock:[122,.059,.88,.18],Pop:[112,.079,.74,.1],Metal:[152,.041,1.06,.31]})[signal.genre]||[112,.06,.75,.13]
  amount+=((dance?1:sing?.43:0)-amount)*(1-Math.exp(-dt*7))
  mic.visible=sing||(dance||mode==='Breakdance')&&signal.showMic
  for(const item of glasses)item.visible=signal.glasses!==false
  phase=signal.beat==null?phase+dt*bpm/60:signal.beat
  const metal=signal.genre==='Metal',pop=signal.genre==='Pop'
  const t=phase*Math.PI,side=Math.sin(t),bounce=.5-.5*Math.cos(t*2),m=amount
  const shoulderRoll=pop?.07*Math.sin(t*2):0
  const accent=metal?Math.max(0,Math.sin(t*2-.25))**3:0
  if(weight)for(const {bone,key,rest} of tracks)bone[key].copy(rest)
  for(const [bone,rest] of bones)bone.quaternion.copy(rest)
  hips.position.copy(home).add(new V(m*swing*side,-m*(.021+.042*bounce),0).applyQuaternion(base).divideScalar(scale))
  twist(xyz(0,.14*m*Math.sin(t-.36),.065*m*side))
  bend.forEach((f,i)=>f(xyz(m*(.035+.035*bounce+.038*accent),m*.105*Math.cos(t-.23*i),m*(-.061*Math.sin(t-.25*i)+shoulderRoll*i*.4))))
  const local=q.clone()
  if(east){const yaw=xyz(0,.175,0);local.premultiply(yaw).multiply(yaw.invert())}
  local.premultiply(xyz(m*nod*Math.sin(2*t-.38),-.21*m*Math.cos(t-.48),.075*m*Math.sin(t-.7)))
  turnNeck(new Q().slerpQuaternions(neutral,local,.31))
  turnHead(new Q().slerpQuaternions(neutral,local,.69))
  for(const limb of limbs){
   const {s,relax,hinge,shoulder,forearm,wrist,plant}=limb
   const p=t+(s<0?Math.PI:0),reach=(.5+.5*s*Math.sin(.5*t+.65))*punch
   shoulder(xyz(-.12-m*(.27+.29*Math.sin(p)),s*m*.12*Math.cos(p),s*(-relax+m*(.15+.65*reach+.12*Math.sin(p-.2)+(pop?.31*Math.sin(p*.5):0)))))
   forearm(new Q().setFromAxisAngle(hinge,.17+m*(.64+.39*Math.sin(p-.41)+reach*.31+.31*accent)))
   wrist(xyz(m*.21*Math.sin(p-.85),s*m*.19*Math.sin(t*.5),-m*.19*Math.cos(p-.7)))
   for(const [curl,j] of limb.fingers){
    const flex=(.11+m*(.11+.09*Math.sin(p-.2*j)+.22*accent))*(j===3?.65:1)
    curl(xyz(0,0,-s*flex))
   }
   if(m>.001)plant(.047*m*Math.max(0,-s*side)**2)
  }
  weight=T.MathUtils.clamp(weight+(mode==='Breakdance'?1:-1)*dt/.16,0,1)
  if(weight){
   time=(time+dt)%clip.duration
   for(const {bone,key,rest,target,sample} of tracks){
    target.fromArray(sample.evaluate(time))
    if(bone===head||bone===neck)target.multiply(rest.clone().invert().multiply(bone.quaternion))
    if(key==='position')bone.position.lerp(target,weight)
    else bone.quaternion.slerp(target,weight)
   }
  }else time=0
  model.position.x=(east?-.042:0)+x*.45
 }
}
