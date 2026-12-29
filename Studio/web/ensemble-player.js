import * as T from 'three'
import {expression} from './rig-import-face.js'
import {stageHands} from './ensemble-stage.js'

const V=T.Vector3,Q=T.Quaternion,point=o=>o.getWorldPosition(new V()),q=o=>o.getWorldQuaternion(new Q())
const rot=(x,y,z=0)=>new Q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const clamp=T.MathUtils.clamp
export const profiles={
 natural:['Natürlich',1,1,1],shy:['Schüchtern',.44,.74,.63],bold:['Selbstbewusst',1.25,1.08,1.14],
 fragile:['Verletzlich',.69,1.18,.88],rebel:['Rebellisch',1.36,1.22,1.23],dream:['Verträumt',.76,.91,1],fierce:['Energisch',1.53,1.12,1.27]
}
function addMic(rig){
 const h=rig.rest.Head.p,head=rig.bones.Head,r=T.MathUtils.clamp((1.77-h.y)*.71,.105,.168)
 const dark=new T.MeshStandardMaterial({color:0x0f1621,roughness:.5,metalness:.4})
 const path=new T.CatmullRomCurve3([[-.77,.09,-.2],[-.8,-.08,.24],[-.55,-.155,.72],[-.296,-.18,.98]].map(p=>new V(...p).multiplyScalar(r).add(h)))
 for(const [geo,p] of [[new T.TubeGeometry(path,24,.0028,8),new V()],[new T.SphereGeometry(.009,12,8),path.getPoint(1)]]){
  const mesh=new T.Mesh(geo,dark)
  mesh.position.copy(p);rig.root.add(mesh);head.attach(mesh)
 }
}
export function player(rig,role='singer'){
 const {root,bones,rest}=rig
 const musician=role!=='singer'
 const hands=musician?stageHands(role,rig):null
 if(!musician)addMic(rig)
 const local=b=>root.worldToLocal(point(b))
 const rootQ=new Q()
 function set(key,delta){
  const bone=bones[key]
  if(!bone)return
  bone.quaternion.copy(q(bone.parent).invert()).multiply(rootQ).multiply(delta).multiply(rest[key].q).normalize()
 }
 const fingerAxis={}
 for(const side of ['Left','Right']){
  const wrist=bones[side+'Hand']
  let knuckle
  wrist.traverse(o=>{if(o.isBone&&!knuckle&&/middle/i.test(o.name))knuckle=o})
  if(knuckle)fingerAxis[side]=local(knuckle).sub(local(wrist)).normalize()
 }
 function constrain(side,target,pole,aim){
  const a=side+'Arm',b=side+'ForeArm',c=side+'Hand'
  const dir=target.sub(local(bones[a]))
  const u=rest[b].p.clone().sub(rest[a].p),v=rest[c].p.clone().sub(rest[b].p)
  const d=clamp(dir.length(),Math.abs(u.length()-v.length())+.001,u.length()+v.length()-.001)
  if(d<.003||dir.lengthSq()<.00001)return
  dir.normalize()
  const along=(u.lengthSq()-v.lengthSq()+d*d)/(2*d)
  const mid=pole.addScaledVector(dir,-pole.dot(dir)).normalize().multiplyScalar(Math.sqrt(Math.max(0,u.lengthSq()-along*along))).addScaledVector(dir,along)
  set(a,new Q().setFromUnitVectors(u.normalize(),mid.clone().normalize()))
  const lower=new Q().setFromUnitVectors(v.normalize(),dir.multiplyScalar(d).sub(mid).normalize())
  set(b,lower)
  if(aim&&fingerAxis[side]){
   const forward=fingerAxis[side].clone().applyQuaternion(lower)
   const correction=new Q().setFromUnitVectors(forward,aim.normalize())
   lower.premultiply(new Q().slerp(correction,.91))
  }
  set(c,lower)
 }
 const restFingers=[]
 root.traverse(o=>{
  if(!o.isBone||!/index|middle|ring|pinky/i.test(o.name))return
  const side=/left|_l$/i.test(o.name)?1:-1
  const phase=/index/i.test(o.name)?0:/middle/i.test(o.name)?1:/ring/i.test(o.name)?2:3
  restFingers.push({o,side,phase,base:o.quaternion.clone()})
 })
 const easeFace={}
 function update({signal={},t=0,dt=1/60,mode='',look=0,profile='natural',activity=1,wind=0}){
  const [,weight,expressionWeight,drive]=profiles[profile]||profiles.natural
  root.updateMatrixWorld(true)
  rootQ.copy(q(root))
  const beat=Number.isFinite(signal.beat)?signal.beat:t*1.72
  const phrase=beat*Math.PI*.5,accent=signal.onset||0
  const dance=/Groove|Breakdance|Ribbon|Waltz/.test(mode)
  const amplitude=weight*(musician?.46:dance?1.32:.78)
  const sway=amplitude*Math.sin(phrase),breath=Math.sin(t*2.35)*.012
  const lean=(profile==='shy'?.127:profile==='bold'?-.041:.014)+breath+.03*accent
  const yaw=look*.24+.081*sway
  const nod=profile==='dream'?.045*Math.sin(.82*t):(.016+.027*drive)*Math.cos(beat*Math.PI)
  set('Hips',rot(0,.27*yaw,-.035*sway))
  for(const [k,n] of ['Spine','Spine1','Spine2'].entries())set(n,rot(lean*(k+1)/3,yaw*(k+1)/3,-.05*sway))
  set('Neck',rot(lean+nod*.5,yaw+look*.24,.016*sway))
  set('Head',rot(lean+nod-.035*activity,yaw+look*.49,.068*Math.sin(t*1.15)-.05*sway))
  for(const [i,side] of ['Right','Left'].entries()){
   const s=i*2-1,shoulder=rest[side+'Arm'].p
   const armLength=rest[side+'ForeArm'].p.distanceTo(shoulder)+rest[side+'ForeArm'].p.distanceTo(rest[side+'Hand'].p)
   const lift=amplitude*(.52+.48*Math.sin(t*.81+i*2.3))**2*(dance?.78:.51)*(.27+.73*activity)
   const target=musician?hands(i,beat,signal,t):new V(shoulder.x+s*(.113+armLength*lift),shoulder.y-armLength*(.91-.58*lift),.125+.04*Math.sin(phrase+i))
   let aim=null
   if(role==='keys')aim=new V(.01*s,-.053,.14)
   if(role==='guitar'||role==='bass')aim=i?new V(-.055,.089,-.046):new V(.04,-.083,-.028)
   if(role==='drums')aim=new V(s*.02,-.053,.1)
   constrain(side,target,new V(s*.65,-1,-.38),aim)
  }
  for(const {o,base,side,phase} of restFingers){
   const finger=role==='keys'?.32+.22*Math.sin(beat*Math.PI*2+phase*1.4+side):musician?.38:.073
   o.quaternion.copy(base).multiply(rot(finger*.34,0,side*finger*.29))
  }
  const out=expression(signal,t)
  const amount=1-Math.exp(-Math.max(.001,dt)*37)
  for(const [n,v] of Object.entries(out)){
   let value=v
   if(n.startsWith('eyeLookIn'))value=Math.max(value,clamp((n.endsWith('Left')?-1:1)*look*.47,0,1))
   if(n.startsWith('eyeLookOut'))value=Math.max(value,clamp((n.endsWith('Left')?1:-1)*look*.47,0,1))
   if(n.startsWith('brow')||n.startsWith('mouthSmile'))value*=expressionWeight
   if(n==='jawOpen')value*=Math.min(1.05,drive)
   if(n.startsWith('eyeBlink')||easeFace[n]==null)easeFace[n]=value
   else easeFace[n]+=(value-easeFace[n])*amount
  }
  rig.face.apply(easeFace)
  if(rig.dynamic.parts.length){
   root.updateMatrixWorld(true)
   rig.dynamic.update(t,dt,sway,wind)
  }
 }
 return {root,update,stats:rig.stats,dispose:rig.dispose,rig}
}
