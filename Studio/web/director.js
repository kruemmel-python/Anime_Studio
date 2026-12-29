import * as T from 'three'
import {shotAt,storyAt,finite,clamp} from './director-plan.mjs'
import {createWeather} from './director-weather.js'
import {createLight} from './director-light.js'
import {createPost} from './director-post.js'
import {createStory} from './director-story.js'

export {planStory,shotAt,storyAt} from './director-plan.mjs'

const V=T.Vector3
function landmarks(actor){
 let head,pelvis
 actor.traverse(o=>{
  if(!o.isBone)return
  const n=o.name.replace(/^mixamorig:?/i,'').replace(/_[0-9]+$/,'')
  if(/^(head|kopf)$/i.test(n))head=o
  if(/^(pelvis|hips)$/i.test(n))pelvis=o
 })
 const origin=actor.getWorldPosition(new V())
 let fallback
 if(!head){
  const box=new T.Box3()
  actor.traverseVisible(o=>{
   if(!o.isMesh||!o.geometry?.attributes.position)return
   if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
   box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))
  })
  if(!box.isEmpty())fallback=box.getCenter(new V()).setY(box.min.y+(box.max.y-box.min.y)*.795).sub(origin)
 }
 return {head,pelvis,fallback}
}

export function createDirector(renderer){
 const camera=new T.PerspectiveCamera(),post=createPost(renderer)
 const weather=createWeather(),light=createLight(renderer),cache=new WeakMap()
 const group=new T.Group();group.name='KRYTH · Regie'
 group.add(weather.group,light.group)
 let story=null,loading=null,failed=false,outgoing=null
 function warmup(){
  if(!story)story=createStory()
  if(!loading)loading=story.warmup().catch(e=>{failed=true;loading=null;throw e})
  return loading
 }
 function subject(root){
  if(!root?.isObject3D)return {eye:new V(0,1.56,0),body:new V(0,1,0)}
  if(!cache.has(root)){root.updateWorldMatrix(true,true);cache.set(root,landmarks(root))}
  const {head,pelvis,fallback}=cache.get(root)
  const eye=head?head.getWorldPosition(new V()).add(new V(0,.068,.035)):root.getWorldPosition(new V()).add(fallback||new V(0,1.56,0))
  const body=pelvis?pelvis.getWorldPosition(new V()):eye.clone().setY(eye.y*.62)
  return {eye,body}
 }
 function compose(base,o){
  camera.copy(base,false)
  const main=subject(o.actor),other=o.partner?.isObject3D?subject(o.partner):null
  const shot=shotAt(o)
  const focus=main.eye.clone()
  const center=main.body.clone()
  if(other)center.lerp(other.body,.5)
  if(shot){
   const close=shot.kind==='close',wide=shot.kind==='wide',orbit=shot.kind==='orbit'
   const pair=other&&!close
   if(pair)focus.lerp(other.eye,.5)
   else if(other&&o.lead===1)focus.copy(other.eye)
   const target=focus.clone()
   if(wide)target.copy(center).setY(Math.max(.52,focus.y*.56))
   else target.y+=shot.offset*Math.max(.82,focus.y/1.53)
   const span=Math.max(.65,focus.y/1.58)
   const vertical=shot.height*span
   let horizontal=close?.43:wide?1.65:1.04
   if(pair)horizontal=Math.max(horizontal,main.eye.distanceTo(other.eye)+1.2)
   if(o.band&&(wide||orbit)){horizontal=5.28;target.x=0;target.y=1.07}
   const tangent=Math.tan(camera.fov*Math.PI/360)
   const distance=Math.max(vertical,horizontal/Math.max(.22,camera.aspect))/(2*tangent)
   const gain=clamp(finite(o.tracks?.camera?.powerTarget,1))
   const angle=o.band?shot.angle*.44:shot.angle
   camera.position.set(target.x+Math.sin(angle)*distance,target.y+shot.y,target.z+Math.cos(angle)*distance)
   camera.lookAt(target)
   camera.position.lerp(base.position,1-gain)
   camera.quaternion.slerp(base.quaternion,1-gain)
   if(o.band&&wide)focus.copy(center)
  }
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
  const depth=clamp(-focus.applyMatrix4(camera.matrixWorldInverse).z,camera.near+.01,camera.far)
  return {center,depth}
 }
 function motion(base,o){
  const event=o.tracks?.camera
  if(!event||event.mix>=1)return compose(base,o)
  const old=compose(base,{...o,camera:event.prev?.value||'manual',tracks:{camera:{powerTarget:event.prev?.power}}})
  const q=camera.quaternion.clone(),p=camera.position.clone()
  const next=compose(base,o)
  camera.position.lerp(p,1-event.mix)
  camera.quaternion.slerp(q,1-event.mix)
  camera.updateMatrixWorld(true)
  next.depth+=(old.depth-next.depth)*(1-event.mix)
  return next
 }
 function clear(){
  group.removeFromParent()
  weather.clear();outgoing?.clear();light.restoreCasters()
 }
 function render(scene,base,options={}){
  const o={...options,time:Math.max(0,finite(options.time))}
  const blending=['weather','camera','light'].some(k=>o.tracks?.[k]?.mix<1)
  if(!(blending||(o.camera&&o.camera!=='manual')||(o.weather&&o.weather!=='off')||o.wind||o.dof||o.reflections||o.shadows||
   (o.light&&o.light!=='off')||(o.story&&o.story!=='off')||(o.style&&o.style!=='clean'))){
   if(group.parent)clear()
   renderer.render(scene,base)
   return
  }
  if(group.parent!==scene){clear();scene.add(group)}
  // The host hides studio scenery during a room change. Effects are reusable
  // across sets and must remain visible for that same draw.
  group.visible=true
  if(o.story&&o.story!=='off'&&!loading&&!failed)warmup().catch(e=>console.warn('Filmhandlung konnte nicht geladen werden',e))
  const cue=storyAt(o)
  const storyKey=o.tracks?.story
  if(cue&&storyKey)cue.mix*=clamp(finite(storyKey.powerTarget,1))*clamp(finite(storyKey.mix,1))
  const {center,depth}=motion(base,o)
  const inset=cue&&cue.mix>0?story?.shot(o,cue,camera.aspect):null
  const fx=o.tracks?.weather
  if(fx?.prev&&fx.mix<1&&fx.prev.value!==fx.value&&fx.prev.value!=='off'){
   if(!outgoing){outgoing=createWeather();group.add(outgoing.group)}
   o.oldWeather=fx.prev.value
   o.oldAmount=fx.prev.power*(1-fx.mix)
   outgoing.update({...o,actor:null,partner:null,weather:o.oldWeather,intensity:o.oldAmount})
  }else if(outgoing)outgoing.group.visible=false
  if(fx&&fx.prev?.value!==fx.value)o.intensity=fx.powerTarget*fx.mix
  weather.update(o)
  const restore=light.update(scene,o,center)
  try{post.render(scene,camera,o,depth,inset,cue)}
  finally{restore()}
 }
 function dispose(){
  clear();weather.dispose();outgoing?.dispose();light.dispose();post.dispose();story?.dispose()
 }
 return {render,dispose,clear,warmup}
}
