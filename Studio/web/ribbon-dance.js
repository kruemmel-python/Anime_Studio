import * as T from 'three'
const V=T.Vector3,Q=T.Quaternion,rad=Math.PI/180
const rot=(x,y,z)=>new Q().setFromEuler(new T.Euler(x*rad,y*rad,z*rad,'YXZ'))
const pos=b=>b.getWorldPosition(new V()),world=b=>b.getWorldQuaternion(new Q())
const rel=(a,b)=>a.clone().invert().multiply(b)
const clamp=T.MathUtils.clamp
// One loop in the supplied clip, starting at the raised hands near 6.75 s.
// Hip offset, dip, turn, lean, head turn, head tilt, then screen-right
// and screen-left wrist goals relative to the shoulder line (centimetres).
const keys=[
 [0,2,0,0,0,0, 25,8,26,-23,10,26],
 [0,0,0,0,0,0, 32,40,12,-60,24,12],
 [1,1,-7,4,0,-6, 18,52,17,-68,12,10],
 [1,2,-6,5,0,-4, 25,46,9,-28,13,28],
 [-1,0,8,-2,7,0, 30,16,24,-23,51,10],
 [-1,2,24,1,39,2, 67,1,11,-27,48,9],
 [-5,1,10,0,8,1, 63,0,15,-18,49,10],
 [-18,3,-8,2,0,-3, 32,7,24,-28,34,11],
 [-23,8,-16,-7,0,-7, 24,-25,19,-21,14,18],
 [-14,0,1,3,0,0, 27,-27,20,-21,50,12],
 [13,4,17,-8,3,-12, 31,-33,17,5,0,32],
 [17,3,15,-3,4,-7, 54,17,15,12,-1,35],
 [8,2,4,0,0,0, 7,-4,29,-6,-5,31],
 [0,4,0,0,0,0, 5,-9,30,-5,-9,30],
 [0,3,-4,5,0,8, 15,0,27,-16,0,29],
 [-11,12,-8,10,0,12, 36,7,24,-32,-3,24],
 [-8,6,-5,7,0,8, 28,10,21,-24,8,22],
 [1,3,5,-2,0,0, -6,-17,32,8,-12,38],
 [1,0,1,-3,0,-4, -2,5,28,2,6,34],
 [-7,6,33,-7,13,-8, 39,-6,25,-40,-10,21],
 [-3,4,18,0,0,0, 39,5,27,-40,4,24],
 [3,0,0,-3,0,-8, -4,-4,33,5,-4,38],
 [-10,2,-9,-5,0,-11, 0,-4,31,-43,-31,17],
 [-10,5,-4,-10,0,-13, 17,-42,17,-27,-6,26],
 [9,4,7,9,0,9, 28,-8,24,-9,-37,28],
 [12,2,15,6,3,7, 30,-15,29,6,-9,34],
 [5,3,13,1,0,2, 44,-33,20,7,-4,32],
 [-10,4,-7,-6,0,-9, 24,3,24,-10,-38,24],
 [7,3,7,4,0,9, 16,-31,23,-12,-1,31],
 [-8,3,-10,-8,0,-10, 4,7,31,-28,-29,21],
 [1,6,0,0,0,0, 26,-41,18,-27,-42,18],
 [1,1,0,1,0,0, 23,-19,20,-32,-38,13],
 [-8,4,-18,-9,-5,-10, -5,-31,32,-47,-21,25],
 [-5,2,-9,-3,0,-4, 6,-20,32,-25,-10,23],
 [6,4,10,3,0,7, 25,-23,30,7,-22,35],
 [7,2,6,3,0,3, 25,3,24,-16,-18,27],
 [1,2,0,1,0,1, 23,6,26,-11,-10,30],
 [0,3,0,0,0,0, 20,4,25,-5,-6,29]
]
const feet=[
 [0,34,0,-34,0],[6,34,0,-34,0],[7,17,9,-34,0],[8,-13,0,-34,0],
 [9,13,19,-34,0],[10,36,0,-34,0],[14,36,0,-34,0],[15,34,3,-34,0],
 [16,34,0,-34,0],[18,34,0,-34,0],[19,4,9,-20,6],[20,12,4,-14,0],
 [21,27,0,-25,0],[22,27,0,-25,0],[23,33,5,-25,0],[24,31,0,-17,8],
 [25,31,0,-26,0],[28,31,0,-26,0],[31,34,0,-34,0],[38,34,0,-34,0]
]
function step(t,k){
 const i=feet.findIndex(row=>row[0]>t)
 if(i<1)return feet[0][k]
 const a=feet[i-1],b=feet[i]
 return T.MathUtils.lerp(a[k],b[k],T.MathUtils.smoothstep(t,a[0],b[0]))
}
function curve(t,k){
 const n=keys.length,i=Math.floor(t),u=t-i
 const at=d=>keys[(i+d+n)%n][k]
 const a=at(-1),b=at(0),c=at(1),d=at(2)
 return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)))
}
function solve(goal,pole,a,b){
 const len=clamp(goal.length(),Math.abs(a-b)+.095,a+b-.002)
 const axis=goal.normalize(),mid=(a*a+len*len-b*b)/(2*len)
 pole.addScaledVector(axis,-pole.dot(axis)).normalize()
 const first=axis.clone().multiplyScalar(mid).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-mid*mid)))
 return [first.clone().normalize(),axis.multiplyScalar(len).sub(first).normalize()]
}
function frame(down,forward){
 const y=down.clone().negate(),x=y.clone().cross(forward).normalize()
 return new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)))
}
const names=['thumb','index','middle','ring','little']
export function ribbonDance(scene,id){
 const phoenix=id==='phoenix',bone=n=>scene.getObjectByName(n)
 const pelvis=bone('pelvis'),spine=bone('spine'),chest=bone('chest'),head=bone('head')
 const q0=new Map(),p0=new Map()
 scene.traverse(b=>{q0.set(b,world(b));if(b.isBone)p0.set(b,pos(b))})
 const sides=[1,-1].map(s=>{
  const get=n=>bone(n+(s>0?'L':'R'))
  const [u,f,w,h,k,a]=['upper_arm','forearm','wrist','thigh','shin','foot'].map(get)
  const dir=(x,y)=>pos(y).sub(pos(x))
  const thumb=dir(get('little01'),get('index01'))
  const bind=(b,v,d)=>rel(frame(v.normalize(),d),world(b))
  const palm=frame(dir(w,get('middle01')).normalize(),thumb)
  return {s,get,u,f,w,h,k,a,palm,ub:bind(u,dir(u,f),new V(0,0,1)),fb:bind(f,dir(f,w),thumb),
   wb:rel(palm,world(w)),length:[dir(u,f),dir(f,w),dir(h,k),dir(k,a)].map(v=>v.length())}
 })
 const data=new Map(),times=[],duration=286/30
 function write(name,v){
  if(!data.has(name))data.set(name,[])
  const arr=data.get(name)
  if(v.isQuaternion&&arr.length&&v.dot(new Q().fromArray(arr,arr.length-4))<0)v.set(-v.x,-v.y,-v.z,-v.w)
  arr.push(...v.toArray())
 }
 for(let i=0;i<=286;i++){
  const t=i%286*keys.length/286,c=k=>curve(t,k)
  times.push(i/30)
  const hip=rot(0,c(2)*.62,-c(3)*.65),torso=rot(3*Math.sin(t*Math.PI/2),c(2),c(3))
  const body=chest?hip.clone().slerp(torso,.6):torso
  const headPose=rot(2,c(4),c(5))
  const center=p0.get(pelvis).clone()
  center.x+=c(0)*.01
  center.y-=.01*c(1)
  const feetNow=sides.map(({s,a,h,length},j)=>{
   const foot=new V(step(t,1+j*2)*.01,p0.get(a).y+.01*step(t,2+j*2),phoenix?p0.get(h).z:0)
   const offset=p0.get(h).clone().sub(p0.get(pelvis)).applyQuaternion(hip)
   const dx=center.x+offset.x-foot.x,dz=center.z+offset.z-foot.z
   const max=foot.y-offset.y+Math.sqrt((length[2]+length[3]-.004)**2-dx*dx-dz*dz)
   return {foot,offset,max}
  })
  // Keep the planted ankle in place and lower the pelvis before the knee locks.
  const ceiling=Math.min(...feetNow.map(v=>v.max))
  center.y=Math.min(center.y-(phoenix?.026:.034),ceiling)
  write('pelvis.position',center)
  const apply=(b,parent,goal)=>write(b.name+'.quaternion',rel(parent.clone().multiply(q0.get(b.parent)),goal.clone().multiply(q0.get(b))))
  apply(pelvis,new Q(),hip);apply(spine,hip,body)
  if(chest)apply(chest,body,torso)
  apply(head,torso,headPose)
  sides.forEach(({s,get,u,f,w,h,k,a,length,ub,fb,wb,palm},j)=>{
   const {foot,offset}=feetNow[j]
   const [thigh,calf]=solve(foot.sub(center).sub(offset),new V(s*.26,0,1),length[2],length[3])
   const tilt=(b,d)=>new Q().setFromUnitVectors(p0.get(b===h?k:a).clone().sub(p0.get(b)).normalize(),d)
   const leg=tilt(h,thigh),shin=tilt(k,calf)
   apply(h,hip,leg);apply(k,leg,shin)
   apply(a,shin,rot(step(t,2+j*2)*1.2,s*8,0))
   const joint=get('knee')
   if(joint)apply(joint,leg,leg.clone().slerp(shin,.5))
   const r=6+3*j
   const reach=new V(c(r),c(r+1),c(r+2)).multiplyScalar(.01)
   const lift=clamp((reach.y+.05)*.35,0,.18)
   const collar=get('clavicle'),rise=rot(0,-s*4,s*lift*50)
   if(collar)apply(collar,torso,torso.clone().multiply(rise))
   const goal=reach.clone().sub(new V(s*(phoenix?.145:.207),lift*.13,0))
   const [arm,lower]=solve(goal,new V(s*1.14,-.72,-.63),length[0],length[1])
   const A=torso.clone().multiply(frame(arm,lower)).multiply(ub)
   const bend=torso.clone().multiply(frame(lower,arm.clone().negate()))
   const roll=32+21*Math.sin((t-j)*Math.PI*6/38)-35*lift
   const B=bend.clone().multiply(rot(0,-s*roll*.42,0)).multiply(fb)
   const C=bend.multiply(rot(-6+6*Math.sin(t*2*Math.PI*5/38),-s*roll,-s*7)).multiply(wb)
   write(u.name+'.quaternion',rel((collar?torso.clone().multiply(rise):torso.clone()).multiply(q0.get(u.parent)),A))
   const flex=rel(A,B)
   write(f.name+'.quaternion',flex)
   write(w.name+'.quaternion',rel(B,C))
   const elbow=get('elbow')
   write(elbow.name+'.quaternion',f.quaternion.clone().slerp(flex,.5).multiply(f.quaternion.clone().invert()).multiply(elbow.quaternion))
   if(phoenix){
    write(get('ribbon').name+'.quaternion',rel(B,torso.clone().multiply(q0.get(get('ribbon')))))
    write(get('veil').name+'.quaternion',rel(A,torso.clone().multiply(q0.get(get('veil')))))
   }
   names.forEach((name,d)=>{
    const curl=.22+.14*Math.sin((t-.05*d)*Math.PI*10/38)+.025*d
    for(let n=1;n<=3;n++){
     const b=get(name+'0'+n),base=rel(palm,q0.get(b.parent))
     const delta=d?rot(n===1?(d-2)*3:0,0,-s*curl*[0,47,54,24][n]):rot(11,0,-s*5)
     write(b.name+'.quaternion',rel(base,delta.multiply(base)).multiply(b.quaternion))
    }
   })
  })
 }
 return new T.AnimationClip('RibbonDance',duration,Array.from(data,([name,v])=>{
  const Track=name.endsWith('.position')?T.VectorKeyframeTrack:T.QuaternionKeyframeTrack
  if(/^(upper_arm|forearm|elbow|veil|ribbon)/.test(name)){
   // Smooth rotations on the loop, including the wraparound, so a nearly
   // straight elbow cannot introduce a sudden axial spin.
   const src=v.slice(),sample=new Q(),mean=new Q()
   for(let i=0;i<=286;i++){
    mean.fromArray(src,i*4)
    let weight=1
    for(const d of [1,-1,2,-2,3,-3,4,-4]){
     const w=Math.exp(-d*d/5)
     weight+=w
     mean.slerp(sample.fromArray(src,((i+d+286)%286)*4),w/weight)
    }
    mean.toArray(v,i*4)
   }
  }
  return new Track(name,times,v)
 }))
}
