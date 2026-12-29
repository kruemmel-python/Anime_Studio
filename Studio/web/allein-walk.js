import * as T from 'three'
import forward from './motions/clip15.js'
import left from './motions/clip7.js'
import right from './motions/clip10.js'

// Each imported FBX contains one full stride. Frame 31 repeats frame 0.
// Extract travel, ankle roll and counter-rotation in the walking frame,
// removing the baked facing angle of the two lateral takes.
const lerp=T.MathUtils.lerp,clamp=x=>T.MathUtils.clamp(x,0,1)
function extract(clip,axis,sign){
 const frames=clip.frames,n=frames.length-1
 const travel=sign*(frames[n].root[axis]-frames[0].root[axis])
 const raw=frames.slice(0,n).map(f=>{
  const angles=name=>new T.Euler().setFromQuaternion(new T.Quaternion(...f.pose[name]).normalize(),'YXZ')
  const hips=angles('Hips'),chest=angles('Spine2')
  return [f.root[1],hips.y,hips.z,chest.y,chest.z,angles('RightFoot').x,angles('LeftFoot').x,
   f.feet[1][1],f.feet[0][1],angles('RightUpLeg').x,angles('LeftUpLeg').x]
 })
 const means=raw[0].map((_,k)=>raw.reduce((sum,row)=>sum+row[k],0)/n)
 function footAt(i,j){
  const turn=Math.floor(i/n)
  return sign*frames[i-turn*n].feet[1-j][axis]+turn*travel
 }
 return phase=>{
  const i=phase*n,a=Math.floor(i),b=(a+1)%n
  const values=raw[a].map((v,k)=>lerp(v,raw[b][k],i-a)-(k===7||k===8?.09:means[k]))
  for(const j of [0,1]){
   const start=j?23:7,end=j?38:23
   const frame=i<start?i+n:i
   const p=lerp(footAt(Math.floor(frame),j),footAt(Math.floor(frame)+1,j),frame%1)
   values.push(clamp((p-footAt(start,j))/(footAt(end,j)-footAt(start,j))))
  }
  return values
 }
}
const takes=[extract(forward,2,1),extract(left,0,1),extract(right,0,-1)]
const period=1.38
export function walk(t,at){
 const cycle=t/period,phase=cycle-Math.floor(cycle)
 const [,,sit,,yaw]=at(t)
 const [ax,az]=at(t-.39),[bx,bz]=at(t+.39)
 const across=(bx-ax)*Math.cos(yaw)-(bz-az)*Math.sin(yaw)
 const speed=Math.hypot(bx-ax,bz-az),weight=clamp(speed/.24)*(1-sit)
 const side=clamp((Math.abs(across)/Math.max(.05,speed)-.34)*1.6)
 const lateral=takes[across>0?1:2](phase)
 const data=takes[0](phase).map((v,k)=>lerp(v,lateral[k],side))
 function foot(j){
  const s=j?1:-1,start=(j?23:7)/31,end=(j?38:23)/31
  const turn=Math.floor(cycle-start),f=cycle-turn
  function plant(clock){
   const [px,pz,seated,,heading]=at(clock*period)
   const shift=new T.Vector3(s*(.139-.052*seated),0,.47*seated-.079).applyAxisAngle(new T.Vector3(0,1,0),heading)
   return {x:px+shift.x,z:pz+shift.z,heading}
  }
  const a=plant(turn+(start+end)/2-.5),b=plant(turn+(start+end)/2+.5)
  const u=clamp((f-start)/(end-start)),swing=Math.sin(Math.PI*u)**2
  const mix=lerp(u*u*(3-2*u),data[11+j],.8)
  const strength=clamp((Math.hypot(b.x-a.x,b.z-a.z)+Math.abs(b.heading-a.heading)*.12)/.41)
  const pitch=data[5+j]*strength*.57*swing
  const lift=strength*(Math.max(0,data[7+j])*.46+.018)*swing
  return {x:lerp(a.x,b.x,mix),z:lerp(a.z,b.z,mix),lift,pitch,
   yaw:lerp(a.heading,b.heading,mix),swing:data[9+j]*weight}
 }
 return {feet:[foot(0),foot(1)],weight,bob:data[0]*weight*.61,hipYaw:data[1]*weight*.84,
  roll:data[2]*weight*.85,twist:data[3]*weight*.74,tilt:data[4]*weight*.56}
}
