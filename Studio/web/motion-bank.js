import {singingGrip} from './singing-grip.js'
import * as T from 'three'
import {breakdance} from './breakdance.js'
import catalog from './motions/catalog.js'
import {motionData,motionRevision} from './project-motion.js'

// A transform-only rest skeleton lets us convert a new clip even during playback.
export function motionBank(model,id,mouth){
 const bones=new Map()
 function copy(node){
  const dst=node.isBone?new T.Bone():new T.Group()
  dst.name=node.name
  if(node.isBone)bones.set(node.name,node)
  dst.position.copy(node.position);dst.quaternion.copy(node.quaternion);dst.scale.copy(node.scale)
  for(const child of node.children)if(child.isBone||child.children.length)dst.add(copy(child))
  return dst
 }
 const rig=copy(model),jobs=new Map(),clips=new Map(),slots=new Map()
 let revision=motionRevision
 function load(key){
  if(revision!==motionRevision){jobs.clear();clips.clear();revision=motionRevision}
  if(jobs.has(key))return jobs.get(key)
  if(!catalog.some(c=>c.id===key))throw Error('Clip unbekannt')
  const job=(async()=>{
   const version=revision,data=await motionData(key)
   if(version!==motionRevision)return
   const clip=breakdance(rig,id,data)
   const list=clip.tracks.map(track=>{
    const [name,prop]=track.name.split('.')
    if(!slots.has(track.name)){
     const bone=bones.get(name),value=bone[prop]
     slots.set(track.name,{value,prior:value.clone(),sample:value.clone(),rest:rig.getObjectByName(name)[prop].clone(),
      head:prop==='quaternion'&&/^(Head|Neck|neck_01)(_|$)/i.test(name.replace(/^mixamorig:?/,''))})
    }
    return {slot:slots.get(track.name),curve:track.createInterpolant()}
   })
   clips.set(key,list)
  })()
  jobs.set(key,job)
  return job
 }
 const grip=singingGrip(model,id,mouth)
 // Use the same leg-length ratio as the FBX retargeter for stage travel.
 const base=new T.Vector3()
 const boneAt=pattern=>[...bones.values()].find(b=>pattern.test(b.name))
 const thigh=boneAt(/(LeftUpLeg(_\d+)?|thighL|thigh_l)$/)
 const shin=boneAt(/(LeftLeg(_\d+)?|shinL|calf_l)$/)
 const foot=boneAt(/(LeftFoot(_\d+)?|footL|foot_l)$/)
 const at=bone=>bone.getWorldPosition(new T.Vector3())
 const stride=thigh&&shin&&foot?(at(thigh).distanceTo(at(shin))+at(shin).distanceTo(at(foot)))/.842:1
 let applied=false,travel=false
 function restore(){
  grip.restore()
  if(travel){model.position.copy(base);travel=false}
  if(applied)for(const slot of slots.values())if(slot.used){slot.value.copy(slot.prior);slot.used=false}
  applied=false
 }
 function apply(seq,guest=false){
  restore()
  for(const {id,time,weight} of seq.layers){
   for(const {slot:s,curve} of clips.get(id)||[]){
    if(!s.used){s.prior.copy(s.value);s.used=true}
    s.sample.fromArray(curve.evaluate(time))
    if(guest&&s.head)s.sample.multiply(s.rest.clone().invert().multiply(s.prior))
    if(s.value.isQuaternion)s.value.slerp(s.sample,weight)
    else s.value.lerp(s.sample,weight)
   }
  }
  if(seq.performance){
   base.copy(model.position);travel=true
   let x=0,z=0
   for(const layer of seq.layers){
    x=T.MathUtils.lerp(x,layer.show?.x||0,layer.weight)
    z=T.MathUtils.lerp(z,layer.show?.z||0,layer.weight)
   }
   // Walk in from the back and perform in front of the archive pillars.
   model.position.x+=x*stride*1.315
   model.position.z+=(z+1.34)*stride*1.19
  }
  applied=true
 }
 return {load,apply,restore,grip:grip.pose}
}
