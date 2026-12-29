import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {room} from './allein-room.js'
import {breakdance} from './breakdance.js'
import walking from './motions/clip15.js'
import breathing from './motions/clip2.js'
import {clamp,smooth,lerp} from './director-plan.mjs'

const V=T.Vector3
function disposeGroup(group,owned=true){
 group.removeFromParent()
 const maps=new Set(),mats=new Set(),geos=new Set()
 group.traverse(o=>{
  if(o.skeleton)o.skeleton.dispose()
  if(!owned)return
  if(o.geometry)geos.add(o.geometry)
  if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material]){
   mats.add(m)
   for(const v of Object.values(m))if(v?.isTexture)maps.add(v)
  }
 })
 for(const x of [...geos,...mats,...maps])x.dispose()
}
async function loadAsset(name){
 const {scene,parser}=await new GLTFLoader().loadAsync('./'+name+'.glb')
 // Some Electron profiles disable local blob URLs. Read the bundled texture
 // directly from the GLB in those profiles.
 const tasks=new Map()
 scene.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material
  if(/glass/i.test(o.name))o.visible=false
  if(/hair|lash/i.test(m.name)){m.transparent=false;m.alphaTest=.36;m.depthWrite=true}
  if(m.map||tasks.has(m))return
  const def=parser.json.materials.find(d=>d.name===m.name)
  const index=def?.pbrMetallicRoughness?.baseColorTexture?.index
  if(index==null)return
  tasks.set(m,(async()=>{
   const img=parser.json.images[parser.json.textures[index].source]
   if(img.bufferView==null)return
   const pixels=await parser.getDependency('bufferView',img.bufferView)
   const image=await createImageBitmap(new Blob([pixels],{type:img.mimeType}),{premultiplyAlpha:'none'})
   m.map=new T.Texture(image);m.map.flipY=false;m.map.colorSpace=T.SRGBColorSpace;m.map.needsUpdate=true
  })())
 })
 await Promise.all(tasks.values())
 return scene
}

function identify(root){
 const names=new Set()
 root.traverse(o=>{if(o.isBone)names.add(o.name.replace(/^mixamorig:?/,''))})
 if(names.has('Hips')&&names.has('Spine2')&&names.has('LeftHand'))return 'thai'
 if(names.has('Hips_64'))return 'east'
 if(names.has('pelvis')&&names.has('upper_armL')&&names.has('head'))return 'varek'
 return null
}
function character(source,owned){
 const id=identify(source)
 if(!id)throw Error('Kein kompatibles Skelett in der Erinnerungsszene')
 const body=owned?source:clone(source)
 body.visible=true;body.position.set(0,0,0);body.quaternion.identity()
 const actor=new T.Group();actor.add(body)
 actor.updateMatrixWorld(true)
 const names=new Map(),face=[]
 const bind=new Map()
 body.traverse(o=>{
  if(o.isSkinnedMesh){
   if(!owned)o.skeleton.bones.forEach((b,i)=>{
    if(b)bind.set(b,o.skeleton.boneInverses[i].clone().invert())
   })
   if(o.morphTargetDictionary)face.push(o)
  }
  if(o.isMesh){o.castShadow=true;o.receiveShadow=true}
  if(o.isBone)names.set(o.name,o)
  if(/VocalHeadset|Microphone|Mikrofon/i.test(o.name))o.visible=false
 })
 // Keep non-bone armature transforms (including Blender's Z-up conversion).
 // Skeleton.pose() assumes root bones are children of an identity transform.
 for(const [bone,world] of bind){
  const parent=bind.get(bone.parent)||bone.parent.matrixWorld
  const local=parent.clone().invert().multiply(world)
  local.decompose(bone.position,bone.quaternion,bone.scale)
 }
 actor.updateMatrixWorld(true)
 const head=Array.from(names.values()).find(b=>/^(mixamorig:?)?Head(_\d+)?$/i.test(b.name))
 const bones=Array.from(names.values())
 const rest=bones.map(b=>[b,b.position.clone(),b.quaternion.clone()])
 const clips=[breathing,walking].map(source=>{
  const clip=breakdance(body,id,source)
  return {length:clip.duration,tracks:clip.tracks.map(track=>{
   const [key,prop]=track.name.split('.')
   return {value:names.get(key)[prop],sample:track.createInterpolant()}
  })}
 })
 function pose(t,x,z,turn,move,gaze,down,smile){
  actor.position.set(x,id==='east'?.032:0,z);actor.rotation.y=turn
  for(const [b,pos,q] of rest){b.position.copy(pos);b.quaternion.copy(q)}
  for(const [i,clip] of clips.entries()){
   const clock=(t*(i?.69:.92))%clip.length
   for(const {value,sample} of clip.tracks){
    const arr=sample.evaluate(clock)
    if(i===0)value.fromArray(arr)
    else if(move>0){
     const target=value.clone().fromArray(arr)
     if(value.isQuaternion)value.slerp(target,move)
     else value.lerp(target,move)
    }
   }
  }
  if(head){
   const q=head.parent.getWorldQuaternion(new T.Quaternion())
   const axis=new V(1,0,0).applyAxisAngle(new V(0,1,0),turn)
   const look=new T.Quaternion().setFromAxisAngle(new V(0,1,0),gaze)
    .multiply(new T.Quaternion().setFromAxisAngle(axis,down))
   head.quaternion.premultiply(q.clone().invert().multiply(look).multiply(q))
  }
  const blink=clamp(1-Math.abs(t%3.73-1.6)/.13)
  for(const o of face){
   const d=o.morphTargetDictionary,w=o.morphTargetInfluences
   for(const key of Object.keys(d)){
    if(/^(mouth|jaw|brow|eye|smile|AA|MBP)/i.test(key))w[d[key]]=0
    if(/^(mouthSmile|smile)/i.test(key))w[d[key]]=smile
    if(/^eyeBlink/i.test(key))w[d[key]]=blink
    if(/^browInnerUp/i.test(key))w[d[key]]=.28*(1-smile)
   }
  }
 }
 return {actor,pose,dispose:()=>disposeGroup(actor,owned)}
}

// A freestanding door against the night window, with a bright strip of hallway.
function threshold(scene){
 const group=new T.Group(),hinge=new T.Group()
 group.position.set(.03,0,-1.84);hinge.position.set(-.52,0,.03)
 group.add(hinge);scene.add(group)
 const walnut=new T.MeshStandardMaterial({color:0x502e20,roughness:.48})
 const oak=new T.MeshStandardMaterial({color:0x8c5639,roughness:.65})
 const brass=new T.MeshStandardMaterial({color:0xe9bc68,roughness:.26,metalness:.7})
 const light=new T.MeshBasicMaterial({color:0xffe6be})
 function box(parent,m,x,y,z,w,h,d){
  const piece=new T.Mesh(new RoundedBoxGeometry(w,h,d,2,Math.min(.014,d*.25)),m)
  piece.position.set(x,y,z);parent.add(piece);piece.castShadow=true;piece.receiveShadow=true
  return piece
 }
 box(group,light,0,1.12,-.32,1.09,2.24,.03)
 for(const x of [-.57,.57]){
  box(group,walnut,x,1.13,0,.10,2.26,.19)
  box(group,brass,x,1.13,.098,.013,2.26,.007)
 }
 box(group,walnut,0,2.28,0,1.32,.126,.26)
 box(hinge,walnut,.52,1.105,0,1.04,2.21,.062)
 for(const y of [.57,1.63])for(const x of [.27,.77]){
  box(hinge,oak,x,y,.048,.39,.91,.032)
  box(hinge,walnut,x,y,.065,.33,.84,.025)
 }
 box(hinge,brass,.91,1,.12,.17,.032,.05)
 const glow=new T.PointLight(0xffbf79,0,4)
 glow.position.set(.15,1.46,.17);group.add(glow)
 return amount=>{hinge.rotation.y=amount*1.52;glow.intensity=8*amount}
}

export function createStory(){
 let setup=null,ready=false,dead=false
 const set=room(),{scene,camera,light}=set
 const door=threshold(scene)
 scene.traverse(o=>{if(o.isMesh)o.receiveShadow=true})
 let fallback=[],active=[]
 const avoidDouble=new WeakMap()
 async function warmup(){
  if(setup)return setup
  setup=Promise.all(['EastGirl','orange'].map(async name=>character(await loadAsset(name),true))).then(actors=>{
   fallback=actors
   for(const a of fallback){
    if(dead){a.dispose();continue}
    scene.add(a.actor)
   }
   ready=!dead
  }).catch(e=>{setup=null;throw e})
  return setup
 }
 function ensure(i,source,alternate=i){
  if(active[i]&&active[i].source===source&&active[i].alternate===alternate)return active[i].character
  if(active[i]&&!fallback.includes(active[i].character))active[i].character.dispose()
  let player=fallback[alternate]
  if(source&&identify(source)){
   try{player=character(source,false);scene.add(player.actor)}
   catch(e){console.warn('Besetzung der Erinnerungsszene',e.message)}
  }
  active[i]={source,character:player,alternate}
  return player
 }
 function shot(o,cue,aspect){
  if(!ready)return null
  const lead=ensure(0,o.actor)
  if(!avoidDouble.has(lead.actor)){
   let red=false
   lead.actor.traverse(m=>{if(m.name==='EyeLeft'||m.name==='Footwear')red=true})
   avoidDouble.set(lead.actor,red)
  }
  const partner=ensure(1,o.partner,avoidDouble.get(lead.actor)?0:1)
  for(const a of fallback)a.actor.visible=a===lead||a===partner
  lead.actor.visible=true
  const {kind,age,progress:p}=cue
  const t=o.time
  const leaving=kind==='departure',meeting=kind==='reunion',detail=kind==='pullover'
  const memory=kind==='memory'
  const step=smooth((p-.2)/.54)
  const transition=leaving?step:meeting?1-step:0
  const opening=leaving||meeting?smooth(p/.2)*smooth((1-p)/.22):0
  door(opening)
  const px=lerp(.42,.03,transition),pz=lerp(.34,-2.07,transition)
  const walk=smooth((p-.16)/.16)*smooth((.82-p)/.16)
  const turn=leaving?lerp(-1.04,-Math.PI-.13,smooth(p/.25)):meeting?lerp(0,-1.045,smooth((p-.61)/.25)):-1.015
  const look=leaving?lerp(.91,2.55,smooth((p-.16)/.62)):meeting?lerp(2.55,.91,smooth((p-.16)/.62)):.91
  const happy=memory?.64:meeting?.69*step:.03
  const x=detail?.34:-.39,z=detail?-.07:.33
  lead.pose(t,x,z,detail?1.03:look,0,detail?.38:.31,detail?.48:leaving?.25*p:.035+.05*Math.sin(t*1.2),happy)
  partner.pose(age+1.17,px,pz,turn,(leaving||meeting)?walk:0,transition>.26?0:-.32,.025+.045*Math.cos(t*1.35),happy)
  partner.actor.visible=!detail&&transition<.985
  light(t,x,z,memory||meeting?.74:.15,.14,[{x:x-.12,z,lift:0},{x:x+.12,z,lift:0}])
  const framing=detail?smooth((p-.12)/.77):leaving?step:meeting?1-step:.5-.5*Math.cos(p*Math.PI)
  const target=detail?new V(.78+.36*framing,1.31-.38*framing,-.62):new V(-.035,lerp(1.43,1.14,transition),-.17*transition)
  const distance=(detail?2.45-framing*.81:memory?2.61-.37*framing:3.18+transition*.87)*Math.max(1,1.43/aspect)
  const angle=detail?.29+.16*p:memory?-.38+.67*p:-.11+.27*p
  camera.aspect=aspect;camera.updateProjectionMatrix()
  camera.position.set(target.x+Math.sin(angle)*distance,1.52-(leaving?.17*p:0),target.z+Math.cos(angle)*distance)
  camera.lookAt(target)
  const focus=detail?lerp(.05,-.69,framing):leaving?lerp(.33,pz,smooth((p-.19)/.5)):.34
  return {scene,camera,focus:camera.position.distanceTo(new V(target.x,target.y,focus)),actors:[lead.actor,partner.actor]}
 }
 function dispose(){
  dead=true
  for(const slot of active)if(slot&&!fallback.includes(slot.character))slot.character.dispose()
  for(const a of fallback)a.dispose()
  disposeGroup(scene)
 }
 return {warmup,shot,dispose}
}
