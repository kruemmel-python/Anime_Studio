import * as T from 'three'
import ready from './breakdance-data.js'

const V=T.Vector3,Q=T.Quaternion
const point=b=>b.getWorldPosition(new V())
const world=b=>b.getWorldQuaternion(new Q())
const between=(a,b)=>b.clone().sub(a).normalize()
const align=(a,b)=>new Q().setFromUnitVectors(a,b)


// Convert sampled world rotations to local tracks once, before the rig is posed.
// Correct T/A-pose differences independently for each limb and retain twist.
export function breakdance(model,id,motion=ready){
 const original=motion===ready
 const source=n=>new V().fromArray(motion.bind[n])
 model.updateMatrixWorld(true)
 const host=['varek','veyra','phoenix'].includes(id),civil=id==='civil'
 const names=new Map()
 model.traverse(o=>{
  if(o.isBone)names.set(o.name.replace(/^mixamorig:?/,'').replace(/_\d+$/,s=>id==='east'?'':s),o)
 })
 const pick=(key,custom,alt)=>names.get(host?custom:civil?alt:key)
 const pelvis=pick('Hips','pelvis','pelvis')
 const spine=pick('Spine','spine','spine_01'),mid=pick('Spine1',null,'spine_02')
 const chest=pick('Spine2','chest','spine_03')
 const neck=pick('Neck',null,'neck_01'),head=pick('Head','head','head')
 const entries=[],bind=new Map(),data=new Map()
 function add(b,n,next,child){
  if(!b)return
  const rest=world(b),parent=world(b.parent)
  const correction=next?align(between(point(b),point(child)),between(source(n),source(next))):new Q()
  bind.set(b,{rest,parent,correction})
  entries.push({b,n})
 }
 add(pelvis,'Hips');add(spine,chest?'Spine':'Spine2');add(mid,'Spine1')
 add(chest,'Spine2');add(neck,'Neck');add(head,'Head')
 const legs=['Left','Right'].map((side,i)=>{
  const s=i?'R':'L',get=(k,h,c)=>pick(side+k,h+s,c+'_'+s.toLowerCase())
  const arm=get('Arm','upper_arm','upperarm'),elbow=get('ForeArm','forearm','lowerarm'),hand=get('Hand','wrist','hand')
  const thigh=get('UpLeg','thigh','thigh'),shin=get('Leg','shin','calf'),foot=get('Foot','foot','foot')
  if(!pelvis||!arm||!elbow||!hand||!thigh||!shin||!foot)throw Error('Breakdance: unvollständiges Skelett '+id)
  add(get('Shoulder','clavicle','clavicle'),side+'Shoulder')
  const armStart=entries.length
  add(arm,side+'Arm',side+'ForeArm',elbow)
  add(elbow,side+'ForeArm',side+'Hand',hand)
  add(hand,side+'Hand')
  bind.get(hand).correction.copy(bind.get(elbow).correction)
  for(const finger of ['Thumb','Index','Middle','Ring','Pinky']){
   for(let j=1;j<=3;j++){
    const n=side+'Hand'+finger+j
    const f=get('Hand'+finger+j,(finger==='Pinky'?'little':finger.toLowerCase())+'0'+j,finger.toLowerCase()+'_0'+j)
    if(f&&motion.bind[n]){
     add(f,n)
     bind.get(f).correction.copy(bind.get(hand).correction)
    }
   }
  }
  // Keep wrist and finger poses relative to the adjusted forearm.
  const chain=entries.slice(armStart).map(e=>e.b)
  add(thigh,side+'UpLeg',side+'Leg',shin)
  add(shin,side+'Leg',side+'Foot',foot)
  add(foot,side+'Foot')
  const a=point(thigh),b=point(shin),c=point(foot)
  return {side,arm,elbow,chain,fore:between(point(elbow),point(hand)),thigh,shin,foot,a,b,c,knee:host?get('','knee',''):null,joint:host?get('','elbow',''):null,
   upper:a.distanceTo(b),lower:b.distanceTo(c)}
 })
 const distance=(a,b)=>source(a).distanceTo(source(b))

 const home=point(pelvis),scale=(legs[0].upper+legs[0].lower)/(original?1.708:distance('LeftUpLeg','LeftLeg')+distance('LeftLeg','LeftFoot'))
 const rootInverse=pelvis.parent.matrixWorld.clone().invert()
 const times=[],duration=(motion.frames.length-1)/motion.fps
 const center=(Math.max(...motion.frames.map(f=>f.root[0]))+Math.min(...motion.frames.map(f=>f.root[0])))/2
 function write(key,v){
  if(!data.has(key))data.set(key,[])
  const arr=data.get(key)
  if(v.isQuaternion&&arr.length&&v.dot(new Q().fromArray(arr,arr.length-4))<0)v.set(-v.x,-v.y,-v.z,-v.w)
  arr.push(...v.toArray())
 }
 for(const [index,f] of motion.frames.entries()){
  times.push(index/motion.fps)
  const deltas=new Map()
  for(const {b,n} of entries)deltas.set(b,new Q().fromArray(f.pose[n]).normalize().multiply(bind.get(b).correction))
  // Remove net travel so a walk can repeat on the stage without teleporting.
  const path=axis=>T.MathUtils.lerp(motion.frames[0].root[axis],motion.frames.at(-1).root[axis],index/(motion.frames.length-1))
  const root=home.clone().add(new V(f.root[0]-center,f.root[1]-motion.bind.Hips[1],f.root[2]).multiplyScalar(scale))
  if(!original){
   root.x=home.x+(f.root[0]-path(0))*scale
   root.z=home.z+(f.root[2]-path(2))*scale
  }
  // Match ankle contacts to the stage despite different leg and pelvis widths.
  const steps=original&&legs.map(({a,c,upper,lower},j)=>{
   const offset=a.clone().sub(home).applyQuaternion(deltas.get(pelvis))
   const [x,y,z]=f.feet[j]
   const goal=new V(home.x+(x-center)*scale,c.y+Math.max(0,y-.25)*scale,c.z+(z+.04)*scale)
   const dx=goal.x-root.x-offset.x,dz=goal.z-root.z-offset.z
   root.y=Math.min(root.y,goal.y-offset.y+Math.sqrt(Math.max(0,(upper+lower-.001)**2-dx*dx-dz*dz)))
   return {offset,goal}
  })
  write(pelvis.name+'.position',root.clone().applyMatrix4(rootInverse))
  legs.forEach(({a,b,c,upper,lower,thigh,shin,foot,knee,joint,arm,elbow},j)=>{
   if(original){
    // Open in the moving chest plane. Bend forward as the hand swings inward.
    const {chain,fore}=legs[j],sign=j?-1:1
    const torso=deltas.get(chest||spine||pelvis)
    const forward=new V(0,0,1).applyQuaternion(torso)
    const lateral=new V(sign,0,0).applyQuaternion(torso)
    const inward=T.MathUtils.smoothstep(-fore.clone().applyQuaternion(deltas.get(elbow)).dot(lateral),-.15,.72)
    const spread=(id==='orange'?.33:.20)+inward*.09
    const open=new Q().setFromAxisAngle(forward,sign*spread)
    const reach=new Q().setFromAxisAngle(lateral,-sign*(.09+.23*inward))
    const swing=reach.multiply(open)
    for(const bone of chain)deltas.get(bone).premultiply(bone===arm?open:swing)
    const {offset,goal}=steps[j],start=root.clone().add(offset)
    const direction=goal.clone().sub(start),d=Math.max(.001,direction.length())
    direction.normalize()
    const along=(upper*upper-lower*lower+d*d)/(2*d)
    const pole=new V(0,0,1).applyQuaternion(deltas.get(thigh))
    pole.addScaledVector(direction,-pole.dot(direction)).normalize()
    const bend=start.clone().addScaledVector(direction,along).addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)))
    for(const [bone,rest,target] of [[thigh,between(a,b),between(start,bend)],[shin,between(b,c),between(bend,goal)]]){
     const q=deltas.get(bone)
     q.premultiply(align(rest.applyQuaternion(q),target))
    }
   }
   for(const [helper,u,v] of [[knee,thigh,shin],[joint,arm,elbow]])if(helper){
    const half=deltas.get(u).clone().slerp(deltas.get(v),.5)
    write(helper.name+'.quaternion',world(helper.parent).invert().multiply(deltas.get(u).clone().invert()).multiply(half).multiply(world(helper)))
   }
  })
  for(const {b} of entries){
   let p=b.parent
   while(p&&!deltas.has(p))p=p.parent
   const {parent,rest}=bind.get(b)
   const local=parent.clone().invert()
   if(p)local.multiply(deltas.get(p).clone().invert())
   write(b.name+'.quaternion',local.multiply(deltas.get(b)).multiply(rest).normalize())
  }
 }
 return new T.AnimationClip('Breakdance Ready',duration,[...data].map(([key,values])=>
  key.endsWith('.position')?new T.VectorKeyframeTrack(key,times,values):new T.QuaternionKeyframeTrack(key,times,values)))
}
