import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const V=T.Vector3,pi=Math.PI
const paint=(color,metalness=.1,roughness=.46)=>new T.MeshStandardMaterial({color,metalness,roughness})
function workshop(root){
 const bins=new Map()
 function put(g,m,p,axis){
  if(axis)g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),axis.normalize()))
  g.translate(p.x,p.y,p.z)
  if(!bins.has(m))bins.set(m,[])
  const sorted=g.index?g.toNonIndexed():g
  sorted.deleteAttribute('uv')
  bins.get(m).push(sorted)
 }
 const box=(m,x,y,z,w,h,d,r=0,a=0)=>put((r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d)).rotateZ(a),m,new V(x,y,z))
 const rod=(m,a,b,r,r2=r)=>put(new T.CylinderGeometry(r2,r,a.distanceTo(b),16),m,a.clone().lerp(b,.5),b.clone().sub(a))
 const orb=(m,x,y,z,a,b,c)=>put(new T.SphereGeometry(1,20,16).scale(a,b,c),m,new V(x,y,z))
 function finish(){
  for(const [m,objects] of bins){
   const model=new T.Mesh(mergeGeometries(objects),m)
   model.castShadow=model.receiveShadow=true;root.add(model)
   for(const g of objects)g.dispose()
  }
 }
 return {box,rod,orb,finish}
}
function instrument(role,root,height){
 const local=new T.Group();root.add(local);local.position.y=height-1.42
 const {box,rod,orb,finish}=workshop(local)
 const dark=paint(0x12141f,.47),gold=paint(0xf4bc70,.76),steel=paint(0xb7c9df,.81),ivory=paint(0xe5e5e3),red=paint(0x8c2145,.4),wood=paint(0x9b5631)
 const dynamics=[]
 if(role==='guitar'||role==='bass'){
  const bass=role==='bass',slope=.42,tilt=Math.atan(slope)
  const p=(u,v=0,z=.26)=>new V(u-v*Math.sin(tilt),1.04+u*slope+v*Math.cos(tilt),z)
  const glaze=bass?paint(0x117d85,.42):red
  for(const [u,v,w,h] of [[-.19,0,.166,.192],[-.045,.076,.128,.097],[-.04,-.067,.131,.098]]){
   const c=p(u,v,.21)
   orb(glaze,c.x,c.y,c.z,w,h,.043)
  }
  for(const u of [-.22,-.12,-.036]){
   const c=p(u);box(dark,c.x,c.y,c.z,.025,.113,.013,.004,tilt)
  }
  const neck=bass?.68:.59,board=p(neck/2,0,.236)
  box(wood,board.x,board.y,board.z,neck*1.12,.071,.036,.009,tilt)
  for(let i=0;i<18;i++)rod(steel,p(i*neck/18,-.034),p(i*neck/18,.034),.0014)
  for(let i=0;i<(bass?4:6);i++){
   const off=i*(bass?.014:.009)-.022
   rod(steel,p(-.24,off,.271),p(neck+.054,off,.271),bass?.0018:.0011)
  }
  const head=p(neck+.044,0,.239)
  box(glaze,head.x,head.y,head.z,.138,.093,.037,.018,tilt)
  for(const s of [-1,1])for(let i=0;i<3;i++){
   const c=p(neck+i*.033,s*.054,.242)
   orb(gold,c.x,c.y,c.z,.011,.014,.008)
  }
  rod(dark,new V(-.1,1.437,0),p(-.28,.071,.193),.014)
  rod(dark,new V(-.1,1.437,0),p(.02,.04,.176),.013)
 }else if(role==='keys'){
  box(dark,0,1.023,.387,1.19,.114,.362,.024)
  box(red,0,1.08,.503,1.164,.036,.077,.009)
  for(let i=0;i<42;i++){
   const x=(i-20.5)*.026
   box(ivory,x,1.088,.324,.025,.032,.201,.002)
   if(![2,6].includes(i%7))box(dark,x+.013,1.113,.371,.014,.026,.114,.002)
  }
  for(let i=0;i<8;i++)orb(i%2?steel:dark,-.48+i*.043,1.106,.506,.013,.016,.013)
  for(const s of [-1,1]){
   rod(dark,new V(.43*s,.06,.36),new V(-.36*s,.99,.36),.022)
   rod(steel,new V(.43*s,.06,.14),new V(.43*s,.06,.56),.022)
  }
 }else if(role==='drums'){
  const drum=(a,b,r)=>{
   rod(red,a,b,r)
   for(const c of [a,b])rod(steel,c.clone().lerp(a===c?b:a,.064),c,r+.008)
   const top=b.clone().add(b.clone().sub(a).normalize().multiplyScalar(.006))
   rod(ivory,b,top,r-.005)
  }
  drum(new V(0,.353,.36),new V(0,.353,.76),.342)
  for(const s of [-1,1]){
   drum(new V(s*.21,.781,.34),new V(s*.21,1.01,.34),.167)
   const c=new V(s*.46,1.294,.345)
   orb(gold,c.x,c.y,c.z,.205,.012,.205);orb(gold,c.x,c.y+.014,c.z,.046,.023,.046)
   rod(steel,new V(c.x,.032,c.z),c,.009)
   for(let j=0;j<3;j++)rod(steel,new V(c.x,.21,c.z),new V(c.x+.18*Math.cos(2*pi*j/3),.03,c.z+.18*Math.sin(2*pi*j/3)),.008)
   const stick=new T.Mesh(new T.CylinderGeometry(.004,.006,.326,10),wood)
   local.add(stick);dynamics.push(stick)
  }
 }else{
  rod(dark,new V(0,.006,.422),new V(0,1.29,.422),.011)
  rod(steel,new V(0,1.29,.422),new V(0,1.553,.252),.008)
  rod(dark,new V(0,1.518,.287),new V(0,1.58,.22),.018)
  orb(steel,0,1.59,.204,.031,.034,.033)
  orb(dark,0,.014,.422,.146,.016,.146)
 }
 finish()
 return dynamics
}

export function stageHands(role,rig){
 const h=rig.rest.LeftArm.p.y
 const sticks=instrument(role,rig.root,h)
 return (i,beat,signal,t)=>{
  const s=i?1:-1,z=h-1.42,phase=beat*Math.PI
  const impulse=T.MathUtils.clamp(signal.onset||0,0,1)
  const pitch=signal.pitch>40&&signal.pitch<1900?T.MathUtils.clamp(Math.log2(signal.pitch/220)/2,-1,1):null
  if(role==='keys'){
   const note=Math.round((pitch??Math.sin(phase*.54+i))*3+(signal.brightness||0)*2)
   return new V(s*.176+note*.025,1.15+z+.027*Math.abs(Math.sin(phase*1.5+i)),.213)
  }
  if(role==='guitar'||role==='bass'){
   if(i){
    const shift=.274-.052*(pitch??Math.sin(phase*.44))+.042*(signal.bass||0)
    return new V(shift,1.04+shift*.42+z-.06,.296)
   }
   const bass=role==='bass',stroke=(bass?.033:.076)*Math.cos(phase*(bass?2:4))-.038*impulse
   return new V(-.167,1.055+z+stroke,.297)
  }
  if(role==='drums'){
   const swing=.5-.5*Math.cos(phase+i*Math.PI)
   const cymbal=Math.max(0,Math.cos((beat+i*2)*Math.PI*.5))**4
   const hand=new V(s*(.19+.108*cymbal),1.13+z+.14*swing+.155*cymbal,.214)
   const tip=new V(s*(.215+.222*cymbal),1.013+z+.426*swing+.275*cymbal,.478)
   const stick=sticks[i],vector=tip.clone().sub(hand)
   stick.position.copy(hand).addScaledVector(vector,.4);stick.position.y-=z
   stick.quaternion.setFromUnitVectors(new V(0,1,0),vector.normalize())
   return hand
  }
  return new V(s*(.248+.046*Math.sin(t*.9+i)),h-.424+.028*Math.sin(phase*.5+i),.119)
 }
}

// Reuse a single mesh for each material. The audience instances share geometry
// yet clap at different phases. A corridor remains open along the camera axis.
export function concert(root,roles){
 const structure=new T.Group();root.add(structure)
 const {box,rod,orb,finish}=workshop(structure)
 const charcoal=paint(0x131823,.44),steel=paint(0x8a9baa,.68),teal=paint(0x3ceae8),warm=paint(0xff925e)
 teal.emissive.setHex(0x12dbdd);warm.emissive.setHex(0xef7043)
 for(const [key,x,z,w,h] of [['drums',0,-1.69,1.08,.42],['keys',1.125,-1.37,1.18,.24],['choir',-1.16,-1.46,1.06,.24]]){
  if(!roles[key])continue
  box(charcoal,x,h*.5,z,w,h,1.02,.024)
  box(key==='keys'?warm:teal,x,h-.035,z+.51,w-.04,.014,.017)
 }
 for(const s of [-1,1]){
  const x=s*2.88
  box(charcoal,x,.693,-.18,.503,1.38,.48,.04)
  for(const y of [.34,.87,1.209]){
   const r=y>1?.094:.192
   rod(steel,new V(x,y,.059),new V(x,y,.07),r)
   rod(charcoal,new V(x,y,.071),new V(x,y,.079),r*.92)
   orb(steel,x,y,.08,r*.44,r*.44,.027)
  }
  for(const u of [0,.197])rod(steel,new V(x+s*u,.03,-1.92),new V(x+s*u,3.04,-1.92),.024)
  for(let j=0;j<14;j++)rod(steel,new V(x,.202*j,-1.92),new V(x+s*.197,.202*(j+1),-1.92),.011)
 }
 for(const y of [2.77,3])rod(steel,new V(-3.12,y,-1.92),new V(3.12,y,-1.92),.024)
 for(let j=0;j<11;j++){
  const x=(j-5)*.502
  rod(charcoal,new V(x,2.77,-1.92),new V(x,2.583,-1.83),.097)
  orb(j%2?warm:teal,x,2.58,-1.81,.083,.045,.086)
 }
 finish()
 const crowd=new T.Group()
 root.add(crowd)
 const seats=[]
 for(const s of [-1,1])for(let j=0;j<3;j++)for(let i=0;i<7;i++)seats.push([s*(1.63+j*.26+i*.102),.46+i*.351,(i+j*7+s)*7.19])
 const material=paint(0x101426),count=seats.length
 const heads=new T.InstancedMesh(new T.SphereGeometry(1,10,8),material,count)
 const bodies=new T.InstancedMesh(new T.CapsuleGeometry(.145,.36,4,8),material,count)
 const arms=new T.InstancedMesh(new T.CapsuleGeometry(.038,.37,4,8),material,count*2)
 crowd.add(heads,bodies,arms)
 const temp=new T.Object3D()
 function put(mesh,id,x,y,z,sx,sy,sz,a){
  temp.position.set(x,y,z);temp.scale.set(sx,sy,sz);temp.rotation.set(0,0,a)
  temp.updateMatrix();mesh.setMatrixAt(id,temp.matrix)
 }
 return (beat,audience)=>{
  teal.emissiveIntensity=1.6+Math.sin(beat*Math.PI);warm.emissiveIntensity=1.6-Math.sin(beat*Math.PI)
  crowd.visible=audience
  if(!audience)return
  seats.forEach(([x,z,id],i)=>{
   const y=.47+.12*Math.sin(id)+.054*Math.cos(beat*Math.PI+id*.16)
   put(heads,i,x,y,z,.125,.146,.127,0)
   put(bodies,i,x,y-.414,z,1.16,1,1,0)
   for(const s of [-1,1])put(arms,i*2+(s>0?1:0),x+s*.163,y-.042,z,1,1,1,s*(.14+.52*Math.cos(beat*Math.PI*2+id*.2)))
  })
  for(const mesh of [heads,bodies,arms])mesh.instanceMatrix.needsUpdate=true
 }
}
