import * as T from 'three'
import {finishFace} from './onyx-face.js'
import {swayHips,gripStand,refrain} from './stand.js'
import {dressWings} from './onyx-wings.js'
import catalog from './onyx-catalog.mjs'
const clamp=T.MathUtils.clamp
const ease=x=>T.MathUtils.smoothstep(x,0,1)
const $=id=>document.getElementById(id)
const actionMap={KeyG:10,KeyI:14,KeyT:174,KeyL:12,KeyH:11,KeyJ:13,KeyV:95,KeyU:156,KeyO:157}
export async function onyx(loader){
 const {scene,animations}=await loader.loadAsync('./Seraph_Onyx.glb')
 if(animations.length!==catalog.length)throw Error('Onyx · Unvollständige Animationen')
 const nodes=new Map();scene.traverse(o=>nodes.set(o.name,o))
 const get=name=>nodes.get(name)
 const slots=new Map(),cache=new Map()
 const meshes=[]
 scene.traverse(m=>{
  if(!m.isSkinnedMesh)return
  meshes.push(m);m.frustumCulled=false
  const mat=m.material
  if(mat.metalness>.6){mat.metalness=.42;mat.roughness=Math.max(mat.roughness,.34)}
  if(mat.transparent){mat.alphaTest=.26;mat.depthWrite=true;mat.side=T.DoubleSide}
 })
 dressWings(meshes)
 // The staff shares a draw call with the armour. Partition triangles once,
 // leaving all joint weights, vertices and the original index order intact.
 const parts=[]
 for(const m of meshes){
  const g=m.geometry,skin=g.attributes.skinIndex,idx=g.index
  const bones=new Set()
  m.skeleton.bones.forEach((b,j)=>{if(/^(weapon_l|evil_weapon_base|evil_weapon_blades)$/.test(b.name))bones.add(j)})
  if(!idx||!bones.size)continue
  const body=[]
  for(let j=0;j<idx.count;j+=3){
   const a=idx.getX(j),b=idx.getX(j+1),c=idx.getX(j+2)
   if(![a,b,c].every(k=>bones.has(skin.getX(k))))body.push(a,b,c)
  }
  if(body.length!==idx.count)parts.push({g,idx,hidden:new T.BufferAttribute(new idx.array.constructor(body),1)})
 }
 function setWeapon(visible){
  for(const {g,idx,hidden} of parts)g.setIndex(visible?idx:hidden)
 }
 // The unit conversion is already present on Serath_Onyx.
 // Use the actual node references and interpolate only the requested takes.
 function bind(i){
  if(cache.has(i))return cache.get(i)
  const curves=[]
  for(const tr of animations[i].tracks){
   if(tr.name==='Onyx_Rig.scale')continue
   const [name,prop]=tr.name.split('.')
   let s=slots.get(tr.name)
   if(!s){
    const value=get(name)?.[prop]
    if(!value)throw Error('Onyx · '+tr.name)
    s={value,upper:torso.has(name),base:value.clone(),sample:value.clone(),last:value.clone(),from:value.clone(),wing:name.startsWith('wing_'),rotation:prop==='quaternion'}
    slots.set(tr.name,s)
   }
   curves.push({s,curve:tr.createInterpolant()})
  }
  cache.set(i,curves)
  if(cache.size>14)cache.delete(cache.keys().next().value)
  return curves
 }
 const blend=(s,v,w)=>s.rotation?s.value.slerp(v,w):s.value.lerp(v,w)
 function sample(i,t,w=1,wings=false){
  if(!w)return
  for(const {s,curve} of bind(i)){
   if(wings&&!s.wing)continue
   const a=curve.evaluate(t)
   if(w===1)s.value.fromArray(a)
   else blend(s,s.sample.fromArray(a),w)
  }
 }
 const duration=i=>animations[i].duration
 const head=get('head'),jaw=get('C_jaw'),pelvis=get('pelvis')
 // Each segment has its own critically damped response to torso motion.
 const segments=[]
 for(const s of [-1,1]){
  const side=s<0?'r':'l'
  for(let n=1;n<=4;n++)segments.push({bone:get('wing_'+side+'_0'+n),s,n})
  for(const finger of 'abcd')for(let n=1;n<=3;n++){
   const bone=get('wing_finger_'+finger+'_'+side+'_0'+n)
   if(bone)segments.push({bone,s,n:n+4+('abcd'.indexOf(finger)*.19)})
  }
 }
 let previousLift=null,liftSpeed=0,sway=0
 function drift(dt,active,turn){
  const y=pelvis.position.y*.01
  const impulse=previousLift==null?0:clamp((y-previousLift)/Math.max(dt,.008),-1.6,1.6)
  previousLift=y
  liftSpeed+=(impulse-liftSpeed)*(1-Math.exp(-24*dt))
  sway+=((active?1:0)-sway)*(1-Math.exp(-8*dt))
  for(const seg of segments){
   const {bone,n,s}=seg
   const goal=sway*(.016*Math.sin(age*3.4-.31*n+s*.19)-liftSpeed*.034+turn*s*.014)
   const omega=34-2.8*n
   const d=(seg.bend||0)-goal,k=(seg.rate||0)+omega*d,b=Math.exp(-omega*dt)
   seg.bend=goal+(d+k*dt)*b
   seg.rate=((seg.rate||0)-omega*k*dt)*b
   if(Math.abs(seg.bend)>.00001){
    bone.rotateZ(s*seg.bend*(n>4?.42:.82))
    bone.rotateX(seg.bend*.38)
   }
  }
 }
 const basis=new T.Quaternion(),delta=new T.Quaternion(),axis=new T.Vector3(1,0,0)
 const shift=new T.Vector3()
 function localTurn(bone,q){
  bone.parent.getWorldQuaternion(basis)
  delta.copy(basis).invert().multiply(q).multiply(basis)
  bone.quaternion.premultiply(delta)
 }
 function offset(bone,x,y,z){
  bone.parent.getWorldQuaternion(basis)
  bone.position.add(shift.set(x,y,z).applyQuaternion(basis.invert()).multiplyScalar(100))
 }
 let lean=0,roll=0
 let age=0,preview=null,attack=0,flight='ground',air=0,height=0,descent=0
 let fold=true,spread=0,flap=0,wingPhase=0,travel=0,runMix=0,clip=40,elapsed=0,fade=0,stage='Ruhe'
 const velocity=new T.Vector3(),goal=new T.Vector3(),q=new T.Quaternion(),local=new T.Vector3()
 const forward=new T.Vector3(),rot=new T.Quaternion(),spine=get('spine_03')
 const roots=[get('wing_r_01'),get('wing_l_01')]

 const torso=new Set()
 get('spine_01').traverse(o=>torso.add(o.name))
 sample(40,0)
 const neutral=spine.getWorldQuaternion(new T.Quaternion())
 function change(i,seconds=.14){
  if(clip===i)return
  if(i===-1)gaitWeights.fill(0)
  for(const s of slots.values())if(!s.wing)s.from.copy(s.last)
  clip=i;elapsed=0;fade=seconds
 }
 function play(i,loop=false){
  preview={i,time:0,loop};flight='ground';air=attack=height=0;velocity.setScalar(0)
 }
 function land(){descent=height;flight='land';air=0;fold=true}
 function key(code){
  if(concert)return
  if(code==='Digit4'){$('onyxWeapon').click();return}
  if(code==='Escape'){preview=null;flap=attack=0;fold=true;if(flight!=='ground')land();return}
  if(code==='KeyX'){
   preview=null
   if(flight==='hover'||flight==='rise')land()
   else if(flight==='ground'){flight='rise';air=0;fold=true}
  }else if(code==='KeyZ'){preview=null;if(flight==='ground'){fold=!fold;flap=0}}
  else if(code==='KeyY'){preview=null;flap=1.15}
  else if(code==='Space'){
   preview=null
   if(flight==='ground'){flight='jump';air=0}
   else if(flight==='hover')land()
  }else if(code==='KeyV'){preview=null;attack=duration(95)}
  else if(Object.hasOwn(actionMap,code))play(actionMap[code])
 }
 function reset(){
  preview=null;flight='ground';height=air=flap=attack=wingPhase=spread=travel=runMix=0;fold=true
  lean=roll=0;gaitWeights.fill(0);previousLift=null;liftSpeed=sway=0
  for(const s of segments)s.bend=s.rate=0
  stage='Ruhe';scene.position.set(0,0,1.22);scene.rotation.set(0,0,0)
  velocity.setScalar(0);change(40)
 }
 // Each source is sampled in strides, starting at observed left-foot contact.
 // A and D are screen directions for a character facing the camera.
 const gait=[
  [[52,3,.47,4.34],[164,3,.50,6.94]],[[42,3,.53,4.97],[163,2,.47,6.75]],
  [[52,3,.47,4.34],[164,3,.50,6.94]],[[65,1,.57,4.68],[165,3,.50,6.97]]
 ]
 const gaitWeights=[0,0,0,0]
 function locomotion(dt,speed){
  const total=Math.abs(local.x)+Math.abs(local.z)||1
  const amounts=[local.z,-local.z,-local.x,local.x]
  let sum=0,hz=0
  for(let d=0;d<4;d++){
   const w=Math.max(0,amounts[d])/total
   gaitWeights[d]+= (w-gaitWeights[d])*(1-Math.exp(-dt*24))
   if(gaitWeights[d]<.002)gaitWeights[d]=0
   sum+=gaitWeights[d]
  }
  for(let d=0;d<4;d++)for(let r=0;r<2;r++){
   const [id,count,,rate]=gait[d][r]
   hz+=gaitWeights[d]/(sum||1)*(r?runMix:1-runMix)*count/duration(id)*clamp(speed/rate,.83,1.11)
  }
  travel+=dt*hz
  let mass=0
  for(let d=0;d<4;d++)for(let r=0;r<2;r++){
   const weight=gaitWeights[d]*(r?runMix:1-runMix)
   if(weight<.0001)continue
   const [id,count,contact]=gait[d][r]
   mass+=weight
   sample(id,(contact+travel*duration(id)/count)%duration(id),weight/mass)
  }
  if(!mass)sample(40,age%duration(40))
  // The GLB's negative-X strafe backpedals with hips turned +65 degrees.
  // Steer the forward stride toward -X and counter-turn the upper body.
  const left=gaitWeights[2]/(sum||1)
  if(left>0){
   const angle=-Math.PI*.5*left
   const up=new T.Vector3(0,1,0)
   localTurn(pelvis,rot.setFromAxisAngle(up,angle))
   pelvis.position.applyAxisAngle(up,angle)
   for(const name of ['spine_01','spine_02','spine_03'])localTurn(get(name),rot.setFromAxisAngle(up,-angle*.14))
   localTurn(head,rot.setFromAxisAngle(up,-angle*.18))
  }
 }
 // Preserve the fold before the final GLB frames shrink both roots to 1%.
 // The continuous flight oscillator is independent of the body clip clock.
 const tips=[]
 const point=new T.Vector3(),pivot=new T.Vector3(),hinge=new T.Vector3(),up=new T.Vector3(0,1,0)
 // Track the low edges of the skinned membranes, including asymmetric tips.
 function findTips(){
  sample(175,.70,1,true)
  scene.updateMatrixWorld(true)
  for(const m of meshes){
   if(!m.visible||!m.material.name.endsWith("| 13"))continue
   m.skeleton.update()
   for(let j=0;j<m.geometry.attributes.position.count;j++){
    m.getVertexPosition(j,point).applyMatrix4(m.matrixWorld)
    if(point.y<.56)tips.push({m,j,side:point.x>0?1:0})
   }
  }
 }
 findTips()
 const articulate=finishFace(meshes,get)
 function clearGround(){
  scene.updateMatrixWorld(true)
  for(let i=0;i<2;i++){
   const root=roots[i]
   root.getWorldPosition(pivot)
   let maxAngle=0
   for(const {m,j,side} of tips){
    if(i!==side)continue
    m.getVertexPosition(j,point).applyMatrix4(m.matrixWorld)
    if(point.y>=.055)continue
    point.sub(pivot)
    const radius=point.length()
    const angle=Math.asin(clamp((.055-pivot.y)/radius,-1,1))-Math.asin(clamp(point.y/radius,-1,1))
    if(angle>maxAngle){
     maxAngle=angle
     hinge.crossVectors(point,up).normalize()
    }
   }
   if(maxAngle>0)localTurn(root,rot.setFromAxisAngle(hinge,Math.min(.5,maxAngle+.003)))
  }
 }
 function wingLayer(dt,speed,turn,active){
  const flying=flight==='hover'||flight==='rise'||flight==='land'
  const inAir=flight==='rise'?ease(air/.62):flight==='land'?1-ease(air/.87):flying?1:0
  flap=Math.max(0,flap-dt)
  const manual=Math.sin(Math.PI*flap/1.15)
  const target=Math.max(inAir,manual,fold?0:1)
  spread+=clamp(target-spread,-3.3*dt,3.8*dt)
  if(Math.abs(spread-target)<.0001)spread=target
  const effort=clamp(speed/4.7,0,1)
  wingPhase=(wingPhase+dt*2*Math.PI*(.83+.58*effort+.17*runMix))%(2*Math.PI)
  sample(175,.70,1,true)
  if(spread>0)sample(40,age%duration(40),ease(spread),true)
  // Remove extreme chest rotations from attacks while keeping a little follow.
  const body=spine.getWorldQuaternion(new T.Quaternion())
  const correction=body.clone().invert().multiply(scene.quaternion).multiply(neutral)
  correction.slerp(new T.Quaternion(),attack>0?.12:.29)
  forward.set(0,0,1).applyQuaternion(scene.quaternion)
  const swing=(.31+.19*effort)*inAir+.31*manual
  for(let j=0;j<2;j++){
   const sign=j?1:-1,root=roots[j]
   root.quaternion.premultiply(correction)
   const arc=.089*(1-spread)+swing*Math.sin(wingPhase)+inAir*.11
   localTurn(root,rot.setFromAxisAngle(forward,sign*arc))
   if(swing>0)for(let k=2;k<=4;k++){
    const bone=get('wing_'+(j?'l':'r')+'_0'+k)
    localTurn(bone,rot.setFromAxisAngle(forward,sign*swing*.17*Math.sin(wingPhase-.48*(k-1))))
   }
  }
  if(!flying)drift(dt,active,turn)
  else previousLift=null
  if(height<.7&&spread<.98)clearGround()
 }
 function update(dt,keys,seq,editing,arena){
  age+=dt;elapsed+=dt
  const press=k=>editing?0:Number(keys.has(k))
  const x=press('KeyD')-press('KeyA'),z=press('KeyW')-press('KeyS'),turn=press('KeyE')-press('KeyQ')
  const moving=!!(x||z),fast=!!(press('ShiftLeft')||press('ShiftRight'))
  if(moving||turn||editing)preview=null
  if(preview){
   preview.time+=dt
   if(preview.loop)preview.time%=duration(preview.i)
   else if(preview.time>Math.max(.7,duration(preview.i)))preview=null
  }
  const yaw=scene.rotation.y+=turn*dt*2.35
  const d=z?(z>0?0:1):x<0?2:3
  const rate=flight==='hover'?(fast?10:5.7):gait[d][fast?1:0][3]
  goal.set(x,0,z).normalize().applyAxisAngle(T.Object3D.DEFAULT_UP,yaw).multiplyScalar(rate)
  velocity.lerp(goal,1-Math.exp(-dt*(moving?14:19)))
  const px=scene.position.x,pz=scene.position.z
  scene.position.addScaledVector(velocity,dt)
  if(arena){
   const radius=Math.hypot(scene.position.x,scene.position.z)
   if(radius>42){scene.position.x*=42/radius;scene.position.z*=42/radius}
  }else{
   scene.position.x=clamp(scene.position.x,-2.36,2.36)
   scene.position.z=clamp(scene.position.z,.34,Math.min(3.2,Math.sqrt(4.05**2-scene.position.x**2)))
  }
  local.set(scene.position.x-px,0,scene.position.z-pz).applyAxisAngle(T.Object3D.DEFAULT_UP,-yaw)
  const speed=local.length()/Math.max(.001,dt),active=speed>.32
  runMix+=((fast?1:0)-runMix)*(1-Math.exp(-dt*14))
  if(runMix<.003)runMix=0
  if(runMix>.997)runMix=1
  let i=active?-1:turn?turn<0?172:174:40
  stage=active?(fast?'Sprint':'Laufen')+' · '+['vorwärts','rückwärts','links','rechts'][d]:turn?'Drehen':'Ruhe'
  if(flight!=='ground'){
   air+=dt
   if(flight==='jump'){
    stage='Sprung'
    i=air<.25?89:air<.66?81:air<.89?83:85
    const u=clamp((air-.11)/.66,0,1)
    height=2.45*u*(1-u)
    if(air>1.16){flight='ground';height=0}
   }else if(flight==='rise'){
    i=162;stage='Abheben';height=1.32*ease(air/.94)
    if(air>=1.02){flight='hover';air=0}
   }else if(flight==='hover'){
    i=140;stage=active?'Fliegen':'Schweben';height=1.32-.055*Math.sin(wingPhase)
   }else{i=160;stage='Landen';height=descent*(1-ease(air/.76));if(air>=1.17)flight='ground'}
  }else height=0
  scene.position.y=height
  if(preview)i=preview.i
  change(i,flight==='jump'?.085:i===140||i===160?.31:.14)
  const direct=!!seq?.layers?.length
  const take=direct?seq.layers.at(-1):preview
  const takeIndex=direct?Number(take.id.slice(4)):preview?.i
  if(direct){
   sample(40,0)
   for(const layer of seq.layers)sample(Number(layer.id.slice(4)),layer.time,layer.weight)
  }else{
   if(i===-1)locomotion(dt,speed)
   else sample(i,preview?Math.min(duration(i),preview.time):flight==='jump'?elapsed:elapsed*(turn&&flight==='ground'?1.65:1)%duration(i))
   if(i===140&&!preview){
    // Retain suspended legs. Use the same breathing, shoulders, fingers and
    // head as ground idle, including the pelvis orientation under the spine.
    for(const {s,curve} of bind(40)){
     if((s.upper&&!s.wing)||s.value===pelvis.quaternion)s.value.fromArray(curve.evaluate(age%duration(40)))
    }
    const lag=1-Math.exp(-dt*5.2)
    lean+=(clamp(local.z/(dt||.016)/6,-1,1)*.14-lean)*lag
    roll+=(-clamp(local.x/(dt||.016)/6,-1,1)*.12-roll)*lag
    const across=axis.clone().applyQuaternion(scene.quaternion)
    localTurn(pelvis,rot.setFromAxisAngle(across,lean+.013*Math.sin(wingPhase-.6)))
    localTurn(pelvis,rot.setFromAxisAngle(forward.set(0,0,1).applyQuaternion(scene.quaternion),roll))
    localTurn(head,rot.setFromAxisAngle(across,-lean*.48))
   }else lean=roll=0
   if(fade&&elapsed<fade)for(const s of slots.values())if(!s.wing)blend(s,s.from,1-ease(elapsed/fade))
   if(attack>0){
    attack=Math.max(0,attack-dt)
    const t=duration(95)-attack,w=ease(t/.1)*ease(attack/.2)
    for(const {s,curve} of bind(95))if(s.upper&&!s.wing)blend(s,s.sample.fromArray(curve.evaluate(t)),w)
    stage='Angriff'
   }
  }
  for(const s of slots.values())if(!s.wing)s.last.copy(s.value)
  if(!take||/^(Primary Attack|Q Ability Attack|Jog|Sprint|Idle|Emote|Turn|HitReact|Cast|Jump|Stun)/.test(catalog[takeIndex].name))wingLayer(dt,speed,turn,active)
  if(takeIndex===175)sample(175,Math.min(take.time,.70),1,true)
  const text=take?catalog[takeIndex].name:stage
  if($('action').textContent!==text)$('action').textContent=text
  $('onyxFold').textContent=fold?'Z · Ausbreiten':'Z · Anlegen'
  $('onyxFly').textContent=flight==='hover'||flight==='rise'?'X · Landen':'X · Fliegen'
 }
 const membrane=meshes.find(m=>m.material.name.endsWith('| 13'))
 let concert=false
 function sing({concert:{time:t,song,plan},beat,level}){
  scene.position.set(0,0,0);scene.rotation.set(0,0,0)
  const {spread:chorus,laugh,u,unfold,strike,fold:closing,pulse=0}=refrain(song?t:0,plan?.ranges)
  const flightStart=plan?.outro??187
  const flightLength=plan?Math.max(.1,plan.duration-flightStart):7.24
  const outro=song&&t>flightStart?(t-flightStart)*7.24/flightLength:0
  const release=ease(outro/1.45),rise=ease((outro-1.6)/5.65)
  const flying=ease((outro-1.56)/1.15)
  const w=Math.max(chorus,ease((outro-.68)/1.32))
  const stroke=2*Math.PI*(outro-1.6)*.78
  scene.position.y=rise*4.8-.075*flying*Math.sin(stroke)
  scene.position.z=-.66*rise
  const phase=Math.PI*(beat??(song?(t-.09)*98/60:t*1.5))
  const power=.55+.35*w+.25*(level||0)
  sample(40,t%duration(40))
  if(flying){
   for(const {s,curve} of bind(140)){
    if(!s.upper&&!s.wing&&s.value!==pelvis.quaternion)blend(s,s.sample.fromArray(curve.evaluate(outro%duration(140))),flying)
   }
  }
  if(!flying)swayHips(get,localTurn,phase,power*(1-release))
  if(laugh){
   // Preserve the singing jaw and the planted feet during the laugh.
   for(const {s,curve} of bind(12)){
    if([spine,head,get('neck_01'),get('neck_02'),get('spine_02')].some(b=>b.quaternion===s.value))
     blend(s,s.sample.fromArray(curve.evaluate(u+.28)),laugh*.48)
   }
  }
  for(const n of ['spine_01','spine_02','spine_03']){
   localTurn(get(n),rot.setFromAxisAngle(axis,(.016+.015*Math.sin(phase*2-.5))*power))
   localTurn(get(n),rot.setFromAxisAngle(forward.set(0,0,1),.024*power*Math.sin(phase*.5)))
  }
  localTurn(head,rot.setFromAxisAngle(axis,.065*power*Math.sin(phase*2-1.12)-.04*w))
  localTurn(head,rot.setFromAxisAngle(up,.074*Math.sin(phase*.25)))
  // Wing-only takes stay locked to the audio clock, including after a seek.
  membrane.visible=!song||w>0
  if(!song)sample(175,.70,1,true)
  else if(!w)sample(175,duration(175),1,true)
  else if(closing)sample(175,closing*duration(175),ease(closing/.21),true)
  else{
   const opening=outro>0?w:unfold
   if(opening<1)sample(176,opening*duration(176),1-ease((opening-.32)/.68),true)
   // Only the forward impulse and recovery of E Ability Wing Flap.
   if(strike){
    sample(4,.10+(u+1.13)*.58,.62*strike,true)
    const align=spine.getWorldQuaternion(new T.Quaternion()).invert().multiply(neutral)
    align.slerp(new T.Quaternion(),1-strike)
    for(const root of roots)root.quaternion.premultiply(align)
   }
  }
  for(const [i,root] of roots.entries())localTurn(root,rot.setFromAxisAngle(forward.set(0,0,1),(i?1:-1)*(.09+w*.06*Math.sin(phase)+flying*.33*Math.sin(stroke))))
  if(pulse){
   // Peak on the beat. Let the outer joints follow the shoulder by up to 75 ms.
   const beatAngle=phase*2
   for(const {bone,n,s} of segments){
    if(n>4)continue
    const angle=beatAngle-.26*(n-1)
    const weight=pulse*[0,.064,.033,.024,.016][n]
    localTurn(bone,rot.setFromAxisAngle(up,-s*weight*(.58+Math.cos(angle))))
    localTurn(bone,rot.setFromAxisAngle(forward,-s*weight*.65*Math.cos(angle-.45)))
   }
  }
  if(membrane.visible&&w<1)clearGround()
  if(release<1){
   const rest=[]
   if(release)for(const side of ['l','r'])get('upperarm_'+side).traverse(b=>rest.push([b,b.quaternion.clone()]))
   gripStand(get,localTurn)
   for(const [b,r] of rest)b.quaternion.slerp(r,release)
  }
  if(release)localTurn(head,rot.setFromAxisAngle(axis,-release*.13))
  for(const side of ['L','R'])offset(get(side+'_lip_corner'),(side==='L'?1:-1)*.003*laugh,.006*laugh,0)
  const label=release?'Abflug · Walküren':w>.98?'Refrain · Walküren':'Gesang · Walkürenfels'
  if($('action').textContent!==label)$('action').textContent=label
 }
 function pose(rotation,side,soft,lookup,mode,signal,dt,keys,editing,arena=true){
  if(concert!==!!signal.concert){
   concert=!!signal.concert
   membrane.visible=true
   reset()
   setWeapon(!concert&&$('onyxWeapon').checked)
   if($('onyxActions'))$('onyxActions').hidden=concert
  }
  if(concert)sing(signal)
  else update(dt,keys,signal.sequence,editing,arena)
  localTurn(head,rotation)
  const v=name=>soft[lookup[name]]||0
  const open=clamp(v('jawOpen')+.48*v('AA')+.27*v('O')+.24*v('E'),0,1)
  if(concert){
   const round=v('O')+v('U')
   for(const side of ['L','R'])offset(get(side+'_lip_corner'),(side==='L'?1:-1)*(.003*v('E')-.005*round),.001*v('E'),.003*round)
   offset(get('C_lip_upper_mid'),0,.002*open,.003*round)
   offset(get('C_lip_lower_mid'),0,-.002*open,.003*round)
  }
  articulate(v,open)
  if(open)localTurn(jaw,q.setFromAxisAngle(axis,open*.3))
  for(const s of ['L','R']){
   const shut=.18+.82*v('blink.'+s)
   if(shut){offset(get(s+'_eye_lid_upper_mid'),0,-.008*shut,0);offset(get(s+'_eye_lid_lower_mid'),0,.003*shut,0)}
   offset(get(s+'_lip_corner'),(s==='L'?1:-1)*.003*v('smile'),.004*v('smile'),0)
  }
 }
 const bank={onyx:true,load(id){if(!/^onyx\d+$/.test(id))throw Error('Onyx-Clip erforderlich')},restore(){},grip(){return null}}
 function mount(){
  const toggle=$('onyxWeapon')
  toggle.checked=localStorage.getItem('kryth.onyx.weapon')!=='off'
  setWeapon(toggle.checked)
  toggle.onchange=()=>{
   setWeapon(!concert&&toggle.checked)
   localStorage.setItem('kryth.onyx.weapon',toggle.checked?'on':'off')
   toggle.blur()
  }
  const menu=$('onyxSelect')
  menu.replaceChildren(...catalog.map((c,i)=>new Option(c.name+' · '+c.duration.toFixed(2)+' s',i)))
  menu.value='40'
  $('onyxPlay').onclick=()=>play(+menu.value,$('onyxLoop').checked)
  for(const [id,code] of [['onyxFold','KeyZ'],['onyxFly','KeyX'],['onyxFlap','KeyY'],['onyxStop','Escape']])$(id).onclick=()=>key(code)
 }
 function dispose(){
  articulate.dispose()
  if($('onyxActions'))$('onyxActions').hidden=false
  $('onyxWeapon').onchange=null
  for(const {g,idx,hidden} of parts){
   g.setIndex(hidden);g.dispose();g.setIndex(idx)
  }
  for(const id of ['onyxFold','onyxFly','onyxFlap','onyxStop','onyxPlay'])$(id).onclick=null
  for(const m of meshes){m.geometry.dispose();m.material.map?.dispose();m.material.dispose();m.skeleton.dispose()}
  cache.clear()
 }
 sample(40,0)
 for(const s of slots.values()){s.last.copy(s.value);s.from.copy(s.value)}
 sample(175,.70,1,true)
 return {name:'Seraph Onyx',actorId:'onyx',scene,bank,mount,pose,key,reset,dispose,setWeapon,
  frame(cam,aspect){if(concert)return [[1.54,1.1,0],[1.37,2.32,0],[1.03,Math.max(4.05,(9.9+1.8*ease(scene.position.y))/aspect),0]][cam];const lift=['rise','hover','land'].includes(flight)||flap>0||preview&&/Wing|Hover|Rise|Dive/.test(catalog[preview.i].name);return [[1.63,.93,0],[1.37,2.15,0],[lift?1.14:.94,lift?Math.max(7.25,11/aspect):fold?Math.max(5.45,8.6/aspect):Math.max(5.85,10/aspect),0]][cam]}}
}


