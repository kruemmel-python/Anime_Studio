import {Vector3 as V,Line3,Box3} from 'three'

// Dimensions in scene metres, including the cushion and fabric over the chair.
const furniture=[
 ['Bank',new Box3(new V(-1.91,.37,-.76),new V(-.17,.529,-.288))],
 ['Sitz',new Box3(new V(.865,.37,-.76),new V(1.395,.529,-.288))],
 ['Lehne',new Box3(new V(.88,.52,-.864),new V(1.38,1.14,-.65))],
 ['Kissen',new Box3(new V(-1.88,.52,-.72),new V(-1.35,.67,-.32))]
]
const sides=['Right','Left']
const point=b=>b.getWorldPosition(new V())
function hand(bones,side){
 const key=side+'Hand',w=point(bones[key]),knuckle=point(bones[key+'Middle1'])
 const probes=[[w,.041],[w.clone().lerp(knuckle,.54),.052],[knuckle,.045]]
 for(const finger of ['Index','Middle','Pinky','Thumb','Ring']){
  for(const k of [1,2,3,4])probes.push([point(bones[key+finger+k]),k===1?.018:.012])
 }
 return probes
}
export function avoidContacts(bones,arms,audit){
 const legs=sides.map(side=>new Line3(point(bones[side+'UpLeg']),point(bones[side+'Leg'])))
 const hips=point(bones.Hips),spine=point(bones.Spine1)
 const trunk=new Line3(hips,spine)
 // Protect the upper body as well as the pelvis. Follow the animated spine
 // and shoulder frame, so the guard rotates with the singer during glances.
 const shoulder=point(bones.LeftArm).lerp(point(bones.RightArm),.5)
 const forward=point(bones.LeftArm).sub(shoulder).cross(shoulder.clone().sub(spine)).normalize()
 const chest=new Line3(spine,shoulder.addScaledVector(forward,.039))
 const scratch=new V()
 for(let pass=0;pass<=18;pass++){
  const palms=sides.map(side=>hand(bones,side))
  const moves=[new V(),new V()]
  const hits={}
  const sleeves=sides.map((side,i)=>{
   const elbow=point(bones[side+'ForeArm'])
   return [new Line3(point(bones[side+'Arm']),elbow),new Line3(elbow,palms[i][0][0])]
  })
  function push(i,p,q,d,label,scale=1){
   const diff=p.clone().sub(q),dist=diff.length(),gap=d-dist
   if(gap<=0)return
   if(audit)hits[label]=Math.max(hits[label]||0,gap)
   if(dist<1e-6)diff.set(0,1,0)
   else diff.divideScalar(dist)
   const extra=gap*scale-moves[i].dot(diff)
   if(extra>0)moves[i].addScaledVector(diff,extra)
  }
  // Sleeves taper from the upper arm to the cuff. Probe both directions
  // so contact near an elbow is covered even with skew forearms.
  for(const [i,segments] of sleeves.entries()){
   for(const [k,line] of segments.entries()){
    for(let n=0;n<=10;n++){
     const u=n/10,p=line.at(u,new V()),r=k?.048-.012*u:.059-.011*u
     if(k===1)push(i,p,chest.closestPointToPoint(p,true,scratch),r+.15,'Unterarm-Brust')
     for(const [j,other] of sleeves[1-i].entries()){
      const v=other.closestPointToPointParameter(p,true)
      push(i,p,other.at(v,scratch),r+(j?.048-.012*v:.059-.011*v)+.004,'Ärmel',.65)
     }
    }
   }
  }
  for(const [i,probes] of palms.entries())for(const [p,r] of probes){
   for(const [k,line] of sleeves[1-i].entries()){
    const u=line.closestPointToPointParameter(p,true)
    push(i,p,line.at(u,scratch),r+(k?.048-.012*u:.059-.011*u)+.003,'Hand-Arm')
   }
   push(i,p,chest.closestPointToPoint(p,true,scratch),r+.156,'Hand-Brust')
   for(const leg of legs){
    const u=leg.closestPointToPointParameter(p,true)
    push(i,p,leg.at(u,scratch),r+.122-.05*u,'Bein')
   }
   push(i,p,trunk.closestPointToPoint(p,true,scratch),r+.145,'Becken')
   for(const [label,box] of furniture){
    box.clampPoint(p,scratch)
    if(scratch.equals(p)){
     const top=box.max.y-p.y,front=box.max.z-p.z
     const correction=new V()
     if(top<front)correction.y=top+r
     else correction.z=front+r
     if(correction.lengthSq()>moves[i].lengthSq())moves[i].copy(correction)
     if(audit)hits[label]=Math.max(hits[label]||0,correction.length())
    }else push(i,p,scratch,r+.005,label)
   }
  }
  if(palms[0][0][0].distanceToSquared(palms[1][0][0])<.19){
   let separation=0
   for(const [p,r] of palms[0])for(const [q,s] of palms[1]){
    if(p.distanceToSquared(q)>(r+s+.005)**2)continue
    separation=Math.max(separation,r+s+.005-p.distanceTo(q))
    push(0,p,q,r+s+.005,'Hände',.5)
    push(1,q,p,r+s+.005,'Hände',.5)
   }
   // When fingers interlock, opposing normals can cancel. Separate the palms.
   if(pass>=12&&separation>.0001){
    const apart=palms[0][0][0].clone().sub(palms[1][0][0]).normalize()
    moves[0].addScaledVector(apart,separation)
    moves[1].addScaledVector(apart,-separation)
   }
  }
  if(pass===18||moves.every(d=>d.lengthSq()<1e-8)){
   if(audit)audit(hits,palms)
   break
  }
  for(const [i,delta] of moves.entries())if(delta.lengthSq()>1e-9){
   arms[i](palms[i][0][0].clone().add(delta.clampLength(0,.026).multiplyScalar(.94)))
  }
 }
}
