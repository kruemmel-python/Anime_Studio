import * as T from 'three'
import {prepareRig,recoverTextures} from './rig-import.js'
import {civilianFeatures} from './civilian.js'

const V=T.Vector3,Q=T.Quaternion,{sin,cos,PI}=Math
const rot=(x,y,z=0)=>new Q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b)
const point=o=>o.getWorldPosition(new V())
const orientation=o=>o.getWorldQuaternion(new Q())
const between=(a,b)=>new Q().setFromUnitVectors(a.normalize(),b.normalize())

// Pose in actor space so room placement and camera movement do not change IK.
function actor({root,bones,rest,face}){
 const local=o=>root.worldToLocal(point(o))
 const start=new Q()
 function turn(k,q){
  if(!bones[k])return
  bones[k].quaternion.copy(orientation(bones[k].parent).invert()).multiply(start).multiply(q).multiply(rest[k].q)
 }
 function limb(side,leg,target,pole,aim){
  const [a,b,c]=(leg?['UpLeg','Leg','Foot']:['Arm','ForeArm','Hand']).map(k=>side+k)
  const u=rest[b].p.clone().sub(rest[a].p),v=rest[c].p.clone().sub(rest[b].p)
  const dir=target.clone().sub(local(bones[a]))
  const d=T.MathUtils.clamp(dir.length(),Math.abs(u.length()-v.length())+.001,u.length()+v.length()-.001)
  dir.normalize()
  const along=(u.lengthSq()-v.lengthSq()+d*d)/(2*d)
  const mid=pole.addScaledVector(dir,-pole.dot(dir)).normalize().multiplyScalar(Math.sqrt(Math.max(0,u.lengthSq()-along*along))).addScaledVector(dir,along)
  turn(a,between(u,mid.clone()))
  turn(b,between(v,dir.multiplyScalar(d).sub(mid)))
  turn(c,aim)
 }
 const palm={}
 for(const side of ['Left','Right']){
  const hand=bones[side+'Hand'],finger=hand.children.find(o=>/middle/i.test(o.name))
  palm[side]=finger?local(finger).sub(local(hand)):rest[side+'Hand'].p.clone().sub(rest[side+'ForeArm'].p)
 }
 function arm(side,target,dir,twist=0){
  const s=side==='Left'?1:-1
  const aim=between(palm[side].clone(),dir)
  aim.premultiply(new Q().setFromAxisAngle(dir,twist))
  limb(side,false,target,new V(s*.54,-1,-.28),aim)
 }
 function pose(t,lean,yaw,nod,sway){
  start.copy(orientation(root))
  const spine=['Spine','Spine1','Spine2'].filter(k=>bones[k])
  spine.forEach((k,i)=>{
   const w=(i+1)/spine.length
   turn(k,rot(lean*w,yaw*.27*w,sway*w))
  })
  turn('Neck',rot(lean+nod*.48,yaw*.64,sway))
  turn('Head',rot(lean+nod,yaw,sway+sin(t*.72)*.04))
  const blink=Math.max(0,cos(t*1.72))**180
  face.apply({eyeBlinkLeft:blink,eyeBlinkRight:blink})
 }
 return {root,rest,bones,pose,arm,limb,local}
}

function barSeat(rig,group){
 const {root,rest,pose,limb,arm}=actor(rig)
 const seat=new T.Group()
 seat.name='Girl in Orange · mittlerer Barhocker'
 // The third stool from Stage/saloon/bar.py, facing diagonally down the bar.
 seat.position.set(2.28+.035*sin(7),0,.24)
 seat.rotation.y=.48
 group.add(seat);seat.add(root)
 const hip=rest.LeftUpLeg.p
 root.position.set(0,.847-hip.y,.015-hip.z)
 pose(0,0,0,0,0)
 for(const [side,s] of [['Left',1],['Right',-1]]){
  limb(side,true,new V(.113*s,.315+.022*s,.254+.046*s).sub(root.position),new V(s*.06,0,1),rot(.25,.09*s))
 }
 return (t,beat,energy)=>{
  const watch=ease(Math.cos(t*.56+.6),-.55,.66)
  const pulse=sin(beat*PI+.63)
  pose(t,.079+.024*sin(t*1.14),.44-1.42*watch,.029+.045*pulse+.035*energy,.02*sin(t*1.27))
  // Rest the left hand on the counter and the right one on her knee.
  arm('Left',new V(.282,1.127,.256+.02*sin(.8*t)).sub(root.position),new V(.24,-.1,1),.85)
  arm('Right',new V(-.147,.907+.009*pulse,.278).sub(root.position),new V(.27,-.27,1),-.8)
 }
}

function seated(rig,group,i){
 const {root,rest,pose,limb,arm}=actor(rig)
 const [x,z,r,a,offset]=[[-2.56,-.25,.814,104,-8],[-2.56,-.25,.866,194,6]][i]
 const angle=a*PI/180
 const seat=new T.Group()
 seat.position.set(x+r*cos(angle),0,z-r*sin(angle))
 seat.rotation.y=angle-PI/2+offset*PI/180
 group.add(seat);seat.add(root)
 const hip=rest.LeftUpLeg.p
 root.position.set(0,[.552,.51][i]-hip.y,.036-hip.z)
 // Capture the chair's orientation before solving the fixed leg chains.
 pose(0,0,0,0,0)
 for(const [side,s] of [['Left',1],['Right',-1]]){
  const ankle=rest[side+'Foot'].p
  limb(side,true,new V(.126*s,ankle.y-root.position.y,.34+s*.046-root.position.z),new V(s*.04,0,1),rot(0,s*.14))
 }
 return (time,beat,energy)=>{
  const t=time+i*2.7,b=beat*PI+i*1.54
  const watch=ease(sin(.53*t),-.3,.5)
  const look=[.66,-.41][i]*watch+.1*sin(t*.9)
  pose(t,.12+.04*sin(.81*t),look,.36*(1-watch)+(.026+.049*energy)*sin(b),.032*sin(.7*t))
  for(const [side,s] of [['Left',1],['Right',-1]]){
   const reach=ease(sin(.92*t+s*1.6),.25,.97)
   const tip=(.008+.017*energy)*(1+sin(b*2+s))*.5
   const wrist=new V(s*(.159-.045*reach),.817+.053*reach+tip,.288+.069*reach).sub(root.position)
   arm(side,wrist,new V(-s*.34,-.08-.22*reach,1),s*.8)
  }
 }
}

function drinks(root){
 const bottle=new T.Group(),glass=new T.Group()
 bottle.name='Whiskey';glass.name='Tumbler';root.add(bottle,glass)
 glass.position.set(-.035,1.101,.475)
 const material=(color,metalness=0,roughness=.29)=>new T.MeshStandardMaterial({color,metalness,roughness})
 const amber=material(0xb76a19,.12),gold=material(0xe4b464,.52)
 const brown=material(0x592610,.16,.13),cream=material(0xffdfaa)
 const crystal=material(0xd8efff,.27,.12)
 crystal.transparent=true;crystal.opacity=.32;crystal.depthWrite=false;crystal.side=T.DoubleSide
 function tube(parent,m,r1,r2,bottom,top,open=false){
  const mesh=new T.Mesh(new T.CylinderGeometry(r2,r1,top-bottom,24,1,open),m)
  mesh.position.y=(bottom+top)*.5;parent.add(mesh);return mesh
 }
 tube(bottle,brown,.042,.042,-.13,.052)
 tube(bottle,brown,.042,.014,.052,.082)
 tube(bottle,brown,.014,.014,.082,.177)
 tube(bottle,gold,.017,.017,.162,.178,true)
 tube(bottle,cream,.0425,.0425,-.102,-.019,true)
 for(const y of [-.102,-.032])tube(bottle,gold,.043,.043,y,y+.009,true)
 tube(bottle,brown,.043,.043,-.078,-.061,true)
 tube(glass,crystal,.037,.044,0,.117,true)
 tube(glass,crystal,.037,.038,.001,.014)
 tube(glass,gold,.044,.044,.113,.117,true)
 const drink=tube(glass,amber,.035,.038,0,1)
 const stream=tube(root,amber,.0038,.0055,0,1)
 return {bottle,glass,drink,stream}
}

function barkeeper(rig,group){
 const {root,pose,arm,bones,local}=actor(rig)
 root.position.set(3.72,0,1.41);root.rotation.y=-PI/2
 group.add(root)
 const {bottle,glass,drink,stream}=drinks(root)
 const thumb=bones.RightHand.children.find(b=>/Thumb1/.test(b.name))
 const thumbBase=thumb?.quaternion.clone()
 const fingers=[]
 bones.RightHand.traverse(b=>{
  if(!/Index|Middle|Ring|Pinky/.test(b.name)||!b.children.length)return
  fingers.push([b,b.quaternion.clone(),(/1$/.test(b.name)?.44:.71)*(/Pinky/.test(b.name)?.69:.9)])
 })
 return (t,beat,energy)=>{
  const time=(t+2)%10
  const lift=ease(time,.6,2)-ease(time,5.5,7.1)
  const pour=ease(time,1.76,2.95)-ease(time,4.7,5.77)
  const angle=1.99*pour
  const fill=ease(time,2.67,4.98)-ease(time,7.5,9.98)
  const offer=ease(time,5.75,7.3)-ease(time,8.6,9.85)
  const y=.035+.054*fill
  glass.position.z=.475+.104*offer
  drink.scale.y=y-.012;drink.position.y=(y+.012)/2
  pose(t,.07+.139*lift,.68*(1-lift)-.09*lift,.25*lift+.04*energy*sin(beat*PI),.026*sin(t))
  // Keep the tilted neck over the glass throughout the pour.
  const place=new V(glass.position.x-.178*sin(angle)-.176*(1-pour),1.235+.183*lift,.389+.086*lift)
  const grip=new V(.05*cos(angle),-.05*sin(angle),.077)
  arm('Right',place.clone().sub(grip),new V(0,0,1),.19-angle)
  for(const [bone,base,curl] of fingers)bone.quaternion.copy(base).multiply(rot(curl,0))
  bottle.position.copy(local(bones.RightHand)).add(grip)
  bottle.rotation.z=-angle
  if(thumb?.children.length){
   // Oppose the curled fingers along the back of the bottle.
   const goal=bottle.localToWorld(new V(.034,.04,-.042))
   const dir=thumb.parent.worldToLocal(goal).sub(thumb.position)
   thumb.quaternion.copy(between(thumb.children[0].position.clone().applyQuaternion(thumbBase),dir)).multiply(thumbBase)
  }
  arm('Left',new V(.155-.101*offer,1.171+.018*sin(t),.322+.113*offer),new V(-.34,-.17,1),.7)
  const spout=new V(0,.177,0).applyQuaternion(bottle.quaternion).add(bottle.position)
  const flow=ease(pour,.918,.99)
  stream.visible=flow>.002
  if(stream.visible){
   const drop=spout.y-glass.position.y-y
   stream.scale.set(flow,drop,flow)
   stream.position.copy(spout);stream.position.y-=drop/2
  }
 }
}

export async function guests(loader,room){
 const group=new T.Group()
 group.name='Saloon · Gäste und Ausschank'
 const performers=[]
 for(const [i,name] of ['business','CivilianGirl','orange','thai'].entries()){
  const doc=await loader.loadAsync((name==='CivilianGirl'?'./':'./saloon-')+name+'.glb')
  await recoverTextures(doc)
  if(name==='CivilianGirl')civilianFeatures(doc.scene)
  doc.scene.traverse(m=>{
   if(!m.isMesh)return
   if(/glasses|cornea/i.test(m.name+' '+m.material.name))m.visible=false
   if(name==='thai'){
    m.material=m.material.clone();m.material.transparent=false;m.material.depthWrite=true
    m.material.alphaTest=/hair/i.test(m.name)?.4:0
   }
   if(/hair|eyelash/i.test(m.material.name)){
    m.material.transparent=false;m.material.alphaTest=.35;m.material.side=T.DoubleSide
   }
   m.castShadow=m.receiveShadow=true
  })
  const rig=prepareRig(doc.scene,doc.parser)
  rig.root.name=name
  performers.push(name==='thai'?barkeeper(rig,group):name==='orange'?barSeat(rig,group):seated(rig,group,i))
 }
 room.add(group)
 function animate(t,beat=t*1.7,energy=0){
  for(const update of performers)update(t,beat,energy)
 }
 animate(0)
 return animate
}
