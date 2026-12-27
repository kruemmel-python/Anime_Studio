import * as T from 'three'
const V=T.Vector3,Q=T.Quaternion
const dist=(a,b,aspect)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y)
const sat=x=>Math.max(0,Math.min(1,x))
const point=(p,m)=>new V(m*p.x,-p.y,-p.z)
const at=b=>b.getWorldPosition(new V())

// Associate wrists in image space before mirroring. Each detection is used once.
export function targets(frame,hands,chin,mirror,history){
 const {image:p,world,aspect,time}=frame
 const m=mirror?-1:1,ids=mirror?[12,11]:[11,12]
 const span=Math.max(.15,dist(p[11],p[12],aspect))
 const score=(side,h)=>{
  const w=p[ids[side]+4],a=hands.image[h][0],prev=history[side]
  const d=dist(w,a,aspect)
  return prev&&time-prev.time<260?d*.55+dist(prev,a,aspect)*.45:d
 }
 const list=hands?hands.image.map((_,i)=>i):[]
 const best=[null,null]
 let cost=Infinity
 for(const a of [null,...list])for(const b of [null,...list]){
  if(a!==null&&a===b)continue
  const c=(a===null?.75*span:score(0,a))+(b===null?.75*span:score(1,b))
  if(c<cost){cost=c;best[0]=a;best[1]=b}
 }
 return ids.map((i,side)=>{
  const h=best[side],img=h===null?null:hands.image[h]
  const hand=img?hands.world[h].map(v=>point(v,m)):null
  if(img)history[side]={...img[0],time}
  const w=img?.[0]??p[i+4],s=p[i]
  if(!img&&(w.visibility<.34||w.x<0||w.x>1||w.y<0||w.y>1))return null
  const scale=.41/span
  const z=T.MathUtils.clamp(world[i].z-world[i+4].z,-.15,.58)
  const offset=new V(m*(w.x-s.x)*aspect*scale,(s.y-w.y)*scale,z)
  const pole=point(world[i+2],m).sub(point(world[i],m))
  if(p[i+2].visibility<.38)pole.set(side?-.12:.12,-.25,.04)
  let contact=0,touch=new V(),joint=-1
  if(chin){
   if(img){
    let k=0
    for(let j=1;j<21;j++)if(dist(img[j],chin,aspect)<dist(img[k],chin,aspect))k=j
    contact=sat((.235-dist(img[k],chin,aspect)/span)/.16)
    joint=k
    touch=hand[k].clone().sub(hand[0]).multiplyScalar(1.06)
   }else{
    contact=sat((.48-dist(w,chin,aspect)/span)/.26)
    touch.set(side?.04:-.04,.086,0)
   }
  }
  return {offset,pole,contact,touch,joint,hand}
 })
}
function frame(forward,across){
 const y=forward.normalize(),z=across.cross(y).normalize(),x=y.clone().cross(z)
 return new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z)).normalize()
}
const digits=['thumb','index','middle','ring','little']
export function armSolver(bone,c,localTurn){
 const [arm,fore,wrist,head]=['upper_arm'+c,'forearm'+c,'wrist'+c,'head'].map(bone)
 const fingers=digits.map(d=>[1,2,3].map(i=>bone(d+'0'+i+c)))
 // The chin offsets are in the rest model's coordinate system.
 const restHead=head.getWorldQuaternion(new Q()).invert()
 const chin=at(head).y>1.8?new V(0,-.013,.111):new V(0,.035,.126)
 const pos=new V(),pole=new V(),palm=new Q()
 let age=1,handAge=1,weight=0,samples=null
 function reset(){age=handAge=1;weight=0;samples=null}
 function solve(t,dt,basis){
  const shoulder=at(arm),elbow=at(fore),w=at(wrist)
  const a=shoulder.distanceTo(elbow),b=elbow.distanceTo(w)
  age+=dt;handAge+=dt
  if(t){
   const goal=t.offset.clone().applyQuaternion(basis)
   const headDelta=head.getWorldQuaternion(new Q()).multiply(restHead)
   const anchor=at(head).sub(shoulder).add(chin.clone().applyQuaternion(headDelta))
   const touch=t.touch.clone().applyQuaternion(basis)
   if(t.joint>0&&t.hand){
    // Use the character's own palm length and phalanges for the contact point.
    const d=Math.floor((t.joint-1)/4),chain=fingers[d],idx=1+4*d
    const base=i=>at(fingers[i][0])
    const from=frame(base(2).sub(w),base(1).sub(base(4)))
    const to=frame(t.hand[9].clone().sub(t.hand[0]),t.hand[5].clone().sub(t.hand[17]))
    touch.copy(base(d)).sub(w).applyQuaternion(from.invert()).applyQuaternion(to)
    for(let j=0;j<t.joint-idx;j++){
     const n=Math.min(1,j),len=at(chain[n]).distanceTo(at(chain[n+1]))
     touch.addScaledVector(t.hand[idx+j+1].clone().sub(t.hand[idx+j]).normalize(),j===2?len*.83:len)
    }
    touch.applyQuaternion(basis)
   }
   anchor.sub(touch)
   goal.lerp(anchor,t.contact)
   const rate=age>.45?1:1-Math.exp(-dt*(10+Math.min(23,pos.distanceTo(goal)*150)))
   pos.lerp(goal,rate)
   pole.lerp(t.pole.clone().applyQuaternion(basis),age>.45?1:1-Math.exp(-dt*11))
   age=0
  }
  if(t?.hand){
   const pts=t.hand.map(v=>v.clone().sub(t.hand[0]).applyQuaternion(basis))
   if(handAge>.4||!samples)samples=pts
   else pts.forEach((v,i)=>samples[i].lerp(v,1-Math.exp(-dt*24)))
   handAge=0
  }
  weight+=((age<.2?1:0)-weight)*(1-Math.exp(-dt*14))
  if(weight<.001)return null
  // Analytical two-link IK, with a persistent elbow plane even during occlusion.
  const length=T.MathUtils.clamp(pos.length(),Math.abs(a-b)+.045,a+b-.002)
  const axis=pos.clone().normalize(),along=(length*length+a*a-b*b)/(2*length)
  const out=pole.clone().add(new V(c==='L'?.065:-.065,-.105,.025).applyQuaternion(basis))
  out.addScaledVector(axis,-out.dot(axis))
  if(out.lengthSq()<.0001)out.copy(new V(0,0,1).applyQuaternion(basis)).cross(axis)
  const upper=axis.clone().multiplyScalar(along).addScaledVector(out.normalize(),Math.sqrt(Math.max(0,a*a-along*along)))
  return {vectors:[upper.clone().normalize(),axis.multiplyScalar(length).sub(upper).normalize()],weight}
 }
 function articulate(dt){
  const f=weight*sat((.36-handAge)/.2)
  if(!samples||f<.001)return
  const pts=samples
  const start=at(wrist),base=i=>at(fingers[i][0])
  const from=frame(base(2).sub(start),base(1).sub(base(4)))
  const to=frame(pts[9].clone(),pts[5].clone().sub(pts[17]))
  palm.copy(to).multiply(from.invert())
  localTurn(wrist,new Q().slerp(palm,f))
  fingers.forEach((chain,d)=>{
   for(let j=0;j<3;j++){
    const i=1+d*4+j
    const v=pts[i+1].clone().sub(pts[i]).normalize()
    const old=j<2?at(chain[j+1]).sub(at(chain[j])):at(chain[j]).sub(at(chain[j-1]))
    const q=new Q().setFromUnitVectors(old.normalize(),v)
    localTurn(chain[j],new Q().slerp(q,f*Math.min(1,1.56/Math.max(.001,q.angleTo(new Q())))))
   }
  })
 }
 return {solve,articulate,reset}
}
