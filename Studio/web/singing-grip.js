import * as T from 'three'
const V=T.Vector3,Q=T.Quaternion
const point=b=>b.getWorldPosition(new V())
const rotation=b=>b.getWorldQuaternion(new Q())
const between=(a,b)=>point(b).sub(point(a))
function frame(up,forward){
 const x=up.clone().cross(forward).normalize()
 return new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,up,x.clone().cross(up)))
}
function microphone(){
 const group=new T.Group()
 group.name='SingingHandMic'
 const dark=new T.MeshStandardMaterial({color:0x151828,roughness:.36,metalness:.48})
 const gold=new T.MeshStandardMaterial({color:0xe8b252,roughness:.31,metalness:.62})
 const mesh=new T.MeshStandardMaterial({color:0xb5c4d2,metalness:.32,roughness:.42})
 function part(geometry,material,y){
  const item=new T.Mesh(geometry,material);item.position.y=y;group.add(item)
 }
 const cylinder=(a,b,h,y,m)=>part(new T.CylinderGeometry(a,b,h,24),m,y)
 cylinder(.016,.012,.174,-.008,dark)
 cylinder(.019,.016,.018,.079,dark)
 for(const y of [-.091,-.084,.066,.079])cylinder(y<0?.0126:.017,y<0?.0126:.017,.003,y,gold)
 part(new T.SphereGeometry(.029,32,20),mesh,.108)
 part(new T.SphereGeometry(.0294,16,12),new T.MeshBasicMaterial({wireframe:true,color:0x3c4656}),.108)
 cylinder(.030,.030,.004,.108,gold)
 group.visible=false
 return group
}

export function singingGrip(model,id,mouth){
 const host=['varek','veyra','phoenix'].includes(id)
 const bones=new Map()
 model.traverse(o=>{if(o.isBone)bones.set(o.name.replace(/^mixamorig:?/,'').replace(/_\d+$/,v=>id==='east'?'':v),o)})
 const find=(normal,custom,civil)=>bones.get(host?custom:id==='civil'?civil:normal)
 const head=find('Head','head','head'),arm=find('RightArm','upper_armR','upperarm_r')
 const lower=find('RightForeArm','forearmR','lowerarm_r'),hand=find('RightHand','wristR','hand_r')
 const finger=(n,i)=>find('RightHand'+n+i,(n==='Pinky'?'little':n.toLowerCase())+'0'+i+'R',n.toLowerCase()+'_0'+i+'_r')
 const index=finger('Index',1),pinky=finger('Pinky',1)
 const lips=head.worldToLocal(new V(...(mouth||(id==='phoenix'?[0,1.85,.061]:[0,1.831,.134]))))
 const restHead=rotation(head).invert()
 const restArm=rotation(arm),restLower=rotation(lower),restHand=rotation(hand)
 const upperAxis=between(arm,lower),lowerAxis=between(lower,hand)
 const a=upperAxis.length(),b=lowerAxis.length()
 const size=id==='phoenix'?1.06:host?1.18:id==='civil'?1.07:1
 const knuckle=index?between(hand,index).lerp(between(hand,pinky),.5):new V(-.088,0,.016)
 const axis=index?between(pinky,index).normalize():new V(0,0,1)
 const palm=frame(axis,knuckle)
 const grip=knuckle.clone().applyQuaternion(palm.clone().invert())
 grip.x+=.029*size;grip.z-=.014*size
 const mic=microphone()
 model.add(mic)
 const flex=id==='business'?businessFingers(model):null
 const fingers=[]
 for(const n of ['Index','Middle','Ring','Pinky','Thumb']){
  for(let i=1;i<=3;i++){
   const bone=finger(n,i)
   if(!bone)continue
   const next=finger(n,i+1)
   const dir=next?between(bone,next):between(bone.parent,bone)
   fingers.push({bone,n,i,rest:rotation(bone),dir:dir.normalize().applyQuaternion(palm.clone().invert())})
  }
 }
 const ring=bones.get('elbowR')
 const originals=new Map()
 function set(b,q){
  originals.set(b,b.quaternion.clone())
  b.quaternion.copy(rotation(b.parent).invert().multiply(q))
 }
 function restore(){
  if(mic.visible)flex?.(0)
  mic.visible=false
  for(const [bone,q] of originals)bone.quaternion.copy(q)
  originals.clear()
 }
 function pose(seq){
  let amount=0
  for(const layer of seq.layers)amount=T.MathUtils.lerp(amount,layer.show||layer.id==='clip13'?1:0,layer.weight)
  if(amount<=.001)return
  const headQ=rotation(head).multiply(restHead)
  const focus=head.localToWorld(lips.clone())
  const tip=focus.clone().add(new V(-.018,-.019,.054).multiplyScalar(size).applyQuaternion(headQ))
  const lowered=seq.performance?1-seq.lift:0
  tip.add(new V(-.105,-.23,.085).multiplyScalar(lowered*size).applyQuaternion(headQ))
  const up=new V(.28,.55+.38*lowered,-.79+.41*lowered).normalize().applyQuaternion(headQ)
  const orientation=frame(up,new V(.45,.84,.42).applyQuaternion(headQ))
  const target=tip.addScaledVector(up,-.108*size).sub(grip.clone().applyQuaternion(orientation))
  const shoulder=point(arm),line=target.sub(shoulder)
  const distance=T.MathUtils.clamp(line.length(),Math.abs(a-b)+.004,a+b-.002)
  line.normalize()
  const pole=new V(-.72,-1,.58).applyQuaternion(headQ)
  pole.addScaledVector(line,-pole.dot(line)).normalize()
  const along=(a*a-b*b+distance*distance)/(2*distance)
  const upper=line.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
  const fore=line.multiplyScalar(distance).sub(upper)
  const qa=new Q().setFromUnitVectors(upperAxis.clone().normalize(),upper.normalize())
  const qb=new Q().setFromUnitVectors(lowerAxis.clone().normalize(),fore.normalize())
  set(arm,qa.clone().multiply(restArm))
  set(lower,qb.clone().multiply(restLower))
  if(ring)set(ring,qa.clone().slerp(qb,.5).multiply(ringRest))
  const turn=orientation.multiply(palm.clone().invert())
  set(hand,turn.clone().multiply(restHand))
  for(const {bone,n,i,rest,dir} of fingers){
   const angle=[0,1.03,2.38,3.54][i]
   const aim=n==='Thumb'?[null,new V(.76,.64,.06),new V(.85,-.35,.38),new V(-.08,-.85,.54)][i].normalize():new V(Math.sin(angle),0,Math.cos(angle))
   const delta=new Q().setFromUnitVectors(dir,aim)
   set(bone,turn.clone().multiply(palm).multiply(delta).multiply(palm.clone().invert()).multiply(rest))
  }
  for(const [bone,q] of originals)bone.quaternion.slerp(q,1-amount)
  const actual=rotation(hand).multiply(restHand.clone().invert()).multiply(palm)
  mic.position.copy(model.worldToLocal(point(hand).add(grip.clone().applyQuaternion(actual))))
  mic.quaternion.copy(rotation(model).invert().multiply(actual))
  mic.scale.setScalar(size*Math.min(1,amount*5))
  flex?.(amount)
  mic.visible=true
  return focus
 }
 const ringRest=ring&&rotation(ring)
 return {pose,restore}
}

// This export weights the entire hand to one bone. Bend the skin and nails
// in the original mesh coordinates around the shaft, retaining finger thickness.
function businessFingers(model){
 const groups=[]
 model.traverse(o=>{
  if(!o.isMesh||!['Std_Skin_Arm','Std_Nails'].includes(o.material.name))return
  const attr=o.geometry.attributes.position,points=[]
  for(let i=0;i<attr.count;i++){
   const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i)
   const d=-x-.638,w=z+.025
   if(d<.039||y<1.38)continue
   let dx=d,dy=y-1.47,dz=w
   if(w>.053){
    const t=T.MathUtils.smoothstep(w,.053,.101)
    dy-=.036*t;dz-=.069*t;dx-=.01*t
   }else if(d>.074){
    const len=d-.074,angle=Math.min(3.55,len/.025)
    const radius=.025+dy+.34*len
    const blend=T.MathUtils.smoothstep(len,0,.024)
    dx=T.MathUtils.lerp(d,.074+radius*Math.sin(angle),blend)
    dy=T.MathUtils.lerp(dy,-.025+radius*Math.cos(angle),blend)
   }else continue
   points.push([i,x,y,z,-.638-dx,1.47+dy,dz-.025])
  }
  groups.push({attr,points})
 })
 return amount=>{
  for(const {attr,points} of groups){
   for(const [i,x,y,z,u,v,w] of points)attr.setXYZ(i,x+(u-x)*amount,y+(v-y)*amount,z+(w-z)*amount)
   attr.needsUpdate=true
  }
 }
}
