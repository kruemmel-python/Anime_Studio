import {armSolver} from './hand-ik.js'
import * as T from 'three'
const V=T.Vector3,Q=T.Quaternion
const clamp=T.MathUtils.clamp
const valid=p=>p&&[p.x,p.y,p.z].every(Number.isFinite)&&(p.visibility??1)>.55
const visible=p=>valid(p)&&p.x>.005&&p.x<.995&&p.y>.005&&p.y<.995
const vec=p=>new V(p.x,-p.y,-p.z)
const average=(a,b)=>a.clone().lerp(b,.5)
function limb(image,world,i,j,m){
 if(!visible(image[j])||!valid(world[j])||!valid(world[i]))return null
 const v=vec(world[j]).sub(vec(world[i]))
 if(v.length()<.09)return null
 v.x*=m
 return v.normalize()
}
export function measure(image,world,mirror){
 if(!image||!world||![11,12].every(i=>visible(image[i])&&valid(world[i])))return null
 const m=mirror?-1:1,ls=vec(world[11]),rs=vec(world[12])
 const span=ls.clone().sub(rs),shoulders=average(ls,rs)
 const width=Math.abs(image[11].x-image[12].x)
 if(width<.092||span.length()<.14)return null
 const torso=[23,24].every(i=>visible(image[i])&&valid(world[i]))?
  shoulders.sub(average(vec(world[23]),vec(world[24]))):null
 return {
  yaw:m*Math.atan2(-span.z,Math.max(.08,span.x)),
  roll:m*Math.atan2(span.y,Math.hypot(span.x,span.z)),
  pitch:torso?Math.atan2(torso.z,Math.max(.12,torso.y)):null,
  lean:torso?-m*Math.atan2(torso.x,Math.max(.12,torso.y)):null,
  center:m*(image[11].x+image[12].x)/2,width,
  arms:(mirror?[12,11]:[11,12]).map(i=>{
   const upper=limb(image,world,i,i+2,m)
   return [upper,upper?limb(image,world,i+2,i+4,m):null]
  })
 }
}
export function relative(p,rest){
 const limit=(v,max)=>Math.sign(v)*clamp(Math.abs(v)-.018,0,max)
 const yaw=limit(p.yaw-rest.yaw,.83)
 const drift=clamp((p.center-rest.center)/rest.width,-.72,.72)
 const side=p.lean!==null&&rest.lean!==null?p.lean-rest.lean:-.63*drift
 const tilt=p.pitch!==null&&rest.pitch!==null?p.pitch-rest.pitch:
  Math.log(p.width/rest.width/Math.max(.72,Math.cos(yaw)))*.69
 return new V(limit(tilt,.47),yaw,limit(.69*(p.roll-rest.roll)+.51*side,.5))
}
export function rigUpperBody(scene){
 const bone=name=>scene.getObjectByName(name)
 const spine=bone('spine'),chest=bone('chest'),head=bone('head')
 const arms=['L','R'].map(c=>['upper_arm','forearm','wrist','elbow'].map(n=>bone(n+c)))
 const solvers=['L','R'].map(c=>armSolver(bone,c,localTurn))
 const saved=new Map(),angles=new V()
 const directions=Array.from({length:4},()=>({v:new V(),weight:0}))
 function remember(b){
  if(!saved.has(b))saved.set(b,b.quaternion.clone())
 }
 function restore(){
  for(const [b,q] of saved)b.quaternion.copy(q)
  saved.clear()
 }
 function localTurn(b,delta){
  remember(b)
  const parent=b.parent.getWorldQuaternion(new Q())
  b.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent))
 }
 function apply(pose,dt,faceTracked){
  const k=1-Math.exp(-dt*(pose?19:12))
  const targetAngles=pose?.angles??new V()
  const speed=pose?3.5+Math.min(13,angles.distanceTo(targetAngles)*42):7
  angles.lerp(targetAngles,1-Math.exp(-dt*speed))
  if(!pose&&angles.lengthSq()<1e-8&&directions.every(d=>d.weight<.001))return
  const basis=scene.getWorldQuaternion(new Q())
  const worldHead=faceTracked?head.getWorldQuaternion(new Q()):null
  const turn=new Q().setFromEuler(new T.Euler(angles.x,angles.y,angles.z,'YXZ'))
  turn.premultiply(basis).multiply(basis.clone().invert())
  if(chest){
   localTurn(spine,new Q().slerp(turn,.58))
   localTurn(chest,new Q().slerp(turn,.42))
  }else localTurn(spine,turn)
  // Head orientation is already measured in camera space.
  if(worldHead){
   remember(head)
   head.quaternion.copy(head.parent.getWorldQuaternion(new Q()).invert().multiply(worldHead))
  }
  for(const [side,chain] of arms.entries()){
   const ik=solvers[side].solve(pose?.targets?.[side],dt,basis)
   for(let j=0;j<2;j++){
    const state=directions[side*2+j],target=ik?.vectors[j]??pose?.arms?.[side]?.[j]
    if(ik){
     state.v.copy(target)
     state.weight=ik.weight
    }else{
    state.weight+=((target?1:0)-state.weight)*k
    if(target){
     if(state.v.lengthSq()<.1)state.v.copy(target)
     else state.v.lerp(target,k).normalize()
    }
    }
    if(state.weight<.001)continue
    const a=chain[j],b=chain[j+1]
    const axis=b.getWorldPosition(new V()).sub(a.getWorldPosition(new V())).normalize()
    const dest=ik?state.v:state.v.clone().applyQuaternion(basis)
    const delta=new Q().setFromUnitVectors(axis,dest)
    const limit=ik?Math.PI:j===0?2.45:2.32
    const amount=state.weight*Math.min(1,limit/Math.max(.001,delta.angleTo(new Q())))
    const correction=new Q().slerp(delta,amount)
    localTurn(a,correction)
    if(j&&chain[3])localTurn(chain[3],new Q().slerp(correction,.5))
   }
   solvers[side].articulate(dt)
  }
 }
 return {restore,apply,clear(){restore();solvers.forEach(s=>s.reset());angles.setScalar(0);for(const d of directions){d.v.setScalar(0);d.weight=0}}}
}
