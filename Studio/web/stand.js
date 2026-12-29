import * as T from 'three'
import {poleZ} from './village.js'
const V=T.Vector3,Q=T.Quaternion
const pos=b=>b.getWorldPosition(new V())
const smooth=(t,a,b)=>T.MathUtils.smoothstep(t,a,b)
export const choruses=[[36.8,56.4],[95.6,115.2],[144.6,176.4]]
export function refrain(t,ranges=choruses){
 for(const [a,b] of ranges){
  if(t<a-1.92||t>b+1.5)continue
  const u=t-a
  return {
   spread:smooth(u,-1.92,-.94)*(1-smooth(t,b,b+1.5)),
   unfold:smooth(u,-1.92,-.89),
   strike:smooth(u,-1.13,-.69)*(1-smooth(u,-.48,-.06)),
   pulse:smooth(u,0,.62)*(1-smooth(t,b-.62,b)),
   fold:smooth(t,b,b+1.5),
   laugh:smooth(u,-.36,.28)*(1-smooth(u,2.4,3)),u
  }
 }
 return {spread:0,laugh:0,u:0}
}
function frame(z,y){
 z.normalize()
 const x=y.cross(z).normalize()
 return new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,z.clone().cross(x),z))
}
export function gripStand(get,turn){
 const aim=(a,b,d)=>turn(a,new Q().setFromUnitVectors(pos(b).sub(pos(a)).normalize(),d.normalize()))
 for(const s of [-1,1]){
  const bone=n=>get(n+(s>0?'_l':'_r'))
  const upper=bone('upperarm'),lower=bone('lowerarm'),hand=bone('hand')
  const root=pos(upper),a=root.distanceTo(pos(lower)),b=pos(lower).distanceTo(pos(hand))
  const y=s>0?1.352:1.209
  const toward=new V(-s*.42,.23,.88)
  const handBasis=frame(pos(bone('middle_01')).sub(pos(hand)),pos(bone('index_01')).sub(pos(bone('pinky_01'))))
  const orientation=frame(toward,new V(0,1,0)).multiply(handBasis.invert()).multiply(hand.getWorldQuaternion(new Q()))
  const delta=pos(bone('middle_01')).sub(pos(hand)).applyQuaternion(hand.getWorldQuaternion(new Q()).invert()).applyQuaternion(orientation)
  const wrist=new V(s*.035,y,poleZ+.007).sub(delta)
  const dir=wrist.sub(root),distance=dir.length()
  dir.normalize()
  const pole=new V(s*.76,-1,-.38)
  pole.addScaledVector(dir,-pole.dot(dir)).normalize()
  const along=(a*a+distance*distance-b*b)/(2*distance)
  const elbow=dir.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
  aim(upper,lower,elbow.clone())
  aim(lower,hand,dir.multiplyScalar(distance).sub(elbow))
  hand.quaternion.copy(lower.getWorldQuaternion(new Q()).invert().multiply(orientation))
  for(const finger of ['index','middle','ring','pinky']){
   const [f,m,e]=[1,2,3].map(i=>bone(finger+'_0'+i))
   const h=pos(f).y
   aim(f,m,new V(.002*s,h,poleZ+.035).sub(pos(f)))
   aim(m,e,new V(-.026*s,h,poleZ+.021).sub(pos(m)))
   turn(e,new Q().setFromAxisAngle(new V(0,1,0),s*.13))
  }
  const thumb=bone('thumb_01'),joint=bone('thumb_02')
  aim(thumb,joint,new V(.016*s,y+.04,poleZ-.034).sub(pos(thumb)))
  aim(joint,bone('thumb_03'),new V(-.028*s,y+.035,poleZ-.022).sub(pos(joint)))
 }
}
// Shift the pelvis over the supporting leg and solve both knees back to the
// sampled ankle targets. Preserve each foot's world orientation.
export function swayHips(get,turn,phase,amount){
 const pelvis=get('pelvis'),p=new V(),q=new Q()
 const legs=['l','r'].map(s=>{
  const hip=get('thigh_'+s),knee=get('calf_'+s),foot=get('foot_'+s)
  return {hip,knee,foot,ankle:pos(foot),orientation:foot.getWorldQuaternion(new Q()),pole:pos(knee).sub(pos(hip))}
 })
 const sway=Math.sin(phase*.5+.52)*amount
 p.set(.025*sway,-.005*amount*(1+Math.cos(phase)),.003*amount*Math.sin(phase))
 pelvis.position.addScaledVector(p.applyQuaternion(pelvis.parent.getWorldQuaternion(q).invert()),100)
 turn(pelvis,q.setFromAxisAngle(new V(0,0,1),-.034*sway))
 turn(pelvis,q.setFromAxisAngle(new V(0,1,0),.044*amount*Math.cos(phase*.5)))
 for(const {hip,knee,foot,ankle,orientation,pole} of legs){
  const root=pos(hip),a=pos(knee).distanceTo(root),b=pos(foot).distanceTo(pos(knee))
  const d=ankle.clone().sub(root),len=d.length()
  d.normalize()
  const along=(a*a+len*len-b*b)/(2*len)
  pole.addScaledVector(d,-pole.dot(d)).normalize()
  d.multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
  turn(hip,q.setFromUnitVectors(pos(knee).sub(root).normalize(),d.normalize()))
  turn(knee,q.setFromUnitVectors(pos(foot).sub(pos(knee)).normalize(),ankle.sub(pos(knee)).normalize()))
  foot.quaternion.copy(knee.getWorldQuaternion(q).invert().multiply(orientation))
 }
}
