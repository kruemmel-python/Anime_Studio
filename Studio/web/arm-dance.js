import * as T from 'three'
const V=T.Vector3,Q=T.Quaternion,rad=Math.PI/180
const rot=(x,y,z)=>new Q().setFromEuler(new T.Euler(x*rad,y*rad,z*rad,'ZXY'))
const world=b=>b.getWorldQuaternion(new Q())
const pos=b=>b.getWorldPosition(new V())
const local=(parent,child)=>parent.clone().invert().multiply(child)
const digits=['thumb','index','middle','ring','little']

// Four beats, sampled at the offbeats too. Each gesture includes a release.
// Abduction, forward reach, elbow plane, flexion, pronation and grip.
const phrases={
 Rock:[[16,-7,-24,36,26,.42],[23,14,-34,79,43,.67],[39,44,12,101,5,.88],[42,11,12,53,35,.58],
       [23,-9,-8,24,32,.34],[14,7,-46,68,31,.54],[27,19,-33,81,53,.74],[25,3,-14,46,16,.47]],
 Metal:[[17,-8,-33,50,24,.75],[25,24,-14,83,12,.94],[37,53,22,96,7,.98],[31,6,-5,50,32,.75],
        [21,-11,-24,31,16,.55],[19,12,-40,69,32,.92],[27,24,-24,86,20,.96],[24,3,-8,44,12,.72]],
 Pop:[[20,-7,-20,23,22,.31],[16,8,-49,55,47,.42],[24,24,-43,80,54,.36],[44,23,16,66,23,.18],
      [66,6,36,35,59,.08],[46,-5,21,24,65,.14],[22,2,-23,41,21,.27],[15,9,-45,60,8,.35]],
 Original:[[17,0,-12,28,12,.36],[26,12,-26,52,24,.46],[39,18,8,66,17,.25],[48,11,21,36,42,.16],
           [31,-3,13,28,51,.23],[18,6,-24,42,32,.35],[25,17,-42,66,20,.41],[29,7,-21,48,10,.34]],
 Waltz:[[25,4,-21,32,12,.25],[37,12,11,39,14,.18],[56,15,28,35,29,.12],[68,9,38,28,51,.08],
        [59,5,21,28,44,.11],[38,6,-9,38,24,.23],[24,11,-32,54,10,.28],[19,6,-30,45,2,.29]]
}
function sample(keys,t,k){
 const u=(t+2)%1*keys.length,i=Math.floor(u),f=u-i
 const at=d=>keys[(i+d+keys.length)%keys.length][k]
 const a=at(-1),b=at(0),c=at(1),d=at(2)
 return b+.5*f*((c-a)+f*((2*a-5*b+4*c-d)+f*(3*(b-c)+d-a)))
}
// A common anatomical frame lets Phoenix's angled bind pose and the two
// vertical rigs share gestures without imposing the same bone axes.
function frame(down,thumb){
 const y=down.normalize().negate(),x=y.clone().cross(thumb).normalize()
 return new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)))
}
export function armDance(scene,clip,id,style){
 const keys=phrases[style],tracks=new Map(),times=Array.from({length:97},(_,i)=>clip.duration*i/96)
 const put=(b,q)=>{
  const name=b.name+'.quaternion'
  if(!tracks.has(name))tracks.set(name,[])
  const values=tracks.get(name)
  q.normalize()
  if(values.length&&q.dot(new Q().fromArray(values,values.length-4))<0)q.set(-q.x,-q.y,-q.z,-q.w)
  values.push(...q.toArray())
 }
 for(const s of [-1,1]){
  const bone=n=>scene.getObjectByName(n+(s>0?'L':'R'))
  const upper=bone('upper_arm'),fore=bone('forearm'),wrist=bone('wrist')
  const clav=bone('clavicle'),elbow=bone('elbow'),twist=bone('twist')
  const thumb=pos(bone('index01')).sub(pos(bone('little01')))
  const upperFrame=frame(pos(fore).sub(pos(upper)),new V(0,0,1))
  const foreFrame=frame(pos(wrist).sub(pos(fore)),thumb)
  const handFrame=frame(pos(bone('middle01')).sub(pos(wrist)),thumb)
  const upperBind=local(upperFrame,world(upper)),foreBind=local(foreFrame,world(fore)),handBind=local(handFrame,world(wrist))
  const fingers=digits.map(d=>[1,2,3].map(i=>bone(d+'0'+i)))
  const amplitude=id==='phoenix'?.88:id==='veyra'?.96:1
  const sideGain=s===1?1:.88
  const alternate=style==='Rock'?.306:style==='Metal'?.263:style==='Waltz'?.395:.465
  for(let i=0;i<=96;i++){
   const t=i/96+(s===1?0:alternate)+(id==='phoenix'?.056:id==='veyra'?.028:0)
   const value=(k,delay=0)=>sample(keys,t-delay,k)
   const open=13+(value(0)-13)*amplitude*sideGain+(id==='phoenix'?6:0)
   const reach=value(1)*amplitude+(s<0?3:0)
   const plane=value(2,.018)*amplitude
   const flex=Math.max(15,value(3,.032)*sideGain)
   const roll=value(4,.05)
   const lag=value(3,.07)-value(3,.02)
   const flick=value(0,.063)-value(0)
   const collar=rot(0,-s*value(1,-.018)*.16,s*(value(0,-.018)-18)*.15)
   if(clav)put(clav,local(world(clav.parent),collar.clone().multiply(world(clav))))
   const shoulder=rot(-reach,s*plane,s*open)
   const hinge=shoulder.clone().multiply(rot(-flex,0,0))
   const a=shoulder.multiply(upperBind)
   const b=hinge.clone().multiply(rot(0,-s*roll*.42,0)).multiply(foreBind)
   const palm=hinge.multiply(rot(0,-s*roll,0)).multiply(rot(lag*.37,0,s*(flick*.56-7))).multiply(handBind)
   put(upper,local((clav?collar:new Q()).multiply(world(upper.parent)),a))
   const bend=local(a,b)
   put(fore,bend)
   if(elbow)put(elbow,fore.quaternion.clone().slerp(bend,.5).multiply(fore.quaternion.clone().invert()).multiply(elbow.quaternion))
   if(twist)put(twist,local(world(fore),new Q().setFromAxisAngle(pos(wrist).sub(pos(fore)).normalize(),s*roll*.17*rad).multiply(world(twist))))
   put(wrist,local(b,palm))
   if(id==='phoenix'){
    // Carry the cuffs with the elbow but leave the hanging cloth in the
    // torso frame. The cloth solver handles inertia and body contact.
    put(bone('ribbon'),local(b,world(bone('ribbon'))))
    put(bone('stream'),bone('stream').quaternion.clone())
    put(bone('veil'),local(a,world(bone('veil'))))
   }
   for(const name of ['hand','palm'])if(bone(name))put(bone(name),bone(name).quaternion.clone())
   fingers.forEach((chain,d)=>chain.forEach((joint,j)=>{
    const grip=value(5,.054+.008*d+.009*j)
    const curl=(grip*(.79+.065*d)+.025*d)*(id==='phoenix'?.79:1)
    const delta=d===0?rot((j===0?22:14)*grip,0,-s*grip*10):
     rot(j===0?(d-2.5)*(1-grip)*4:0,0,-s*curl*[54,72,37][j])
    const parent=local(handFrame,world(joint.parent))
    put(joint,local(parent,delta.multiply(parent)).multiply(joint.quaternion))
   }))
  }
 }
 const kept=clip.tracks.filter(t=>!tracks.has(t.name))
 for(const [name,values] of tracks)kept.push(new T.QuaternionKeyframeTrack(name,times,values))
 return new T.AnimationClip(clip.name,clip.duration,kept)
}
