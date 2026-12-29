import * as T from 'three'

const sides=['Left','Right']
export const ARKIT=[
 ...['eyeBlink','eyeLookDown','eyeLookIn','eyeLookOut','eyeLookUp','eyeSquint','eyeWide','mouthSmile','mouthFrown','mouthDimple','mouthStretch','mouthPress','mouthLowerDown','mouthUpperUp','browDown','browOuterUp','cheekSquint','noseSneer'].flatMap(n=>sides.map(s=>n+s)),
 'jawForward','jawLeft','jawRight','jawOpen','mouthClose','mouthFunnel','mouthPucker','mouthLeft','mouthRight','mouthRollLower','mouthRollUpper','mouthShrugLower','mouthShrugUpper','browInnerUp','cheekPuff','tongueOut'
]
const cap=x=>T.MathUtils.clamp(x,0,1)
const labels=new Map(ARKIT.map(k=>[k.toLowerCase(),k]))
const aliases={a:'jawOpen',aa:'jawOpen',blink_l:'eyeBlinkLeft',blink_r:'eyeBlinkRight',blinkleft:'eyeBlinkLeft',blinkright:'eyeBlinkRight',ou:'mouthPucker',oh:'mouthFunnel',u:'mouthPucker',o:'mouthFunnel'}
export function channel(name){
 const n=name.toLowerCase().replace(/^.*[.:/]/,'')
 if(aliases[n])return aliases[n]
 return labels.get(n.replace(/_([lr])$/,(_,s)=>s==='l'?'left':'right').replace(/[^a-z]/g,''))
}

export function expression(signal,t,weight=1){
 const v=signal?.visemes||{}
 const out={},live=signal?.channels||{}
 const phase=(t+Math.sin(.68*t)*.2)%3.85
 const closed=cap(1-Math.abs(phase-1.6)/.13)
 const jaw=(v.jawOpen||0)+.83*(v.AA||0)+.42*(v.E||0)+.22*(v.I||0)+.64*(v.O||0)+.2*(v.U||0)+.22*(v.TD||0)+.48*(v.KG||0)+.17*(v.FV||0)+.34*(v.L||0)+.13*(v.SZ||0)
 const seal=v.MBP||0
 out.jawOpen=cap(jaw||signal?.level*.49||0)*(1-seal*.87)
 out.mouthClose=seal;out.mouthFunnel=.82*(v.O||0)
 out.mouthPucker=.81*(v.U||0);out.tongueOut=.13*(v.L||0)
 out.browInnerUp=.13+.33*out.jawOpen
 for(const s of sides){
  out['eyeBlink'+s]=closed
  out['mouthStretch'+s]=.58*(v.I||0)+.39*(v.E||0)
  out['mouthSmile'+s]=.06+.35*(signal?.laugh||0)
  out['mouthLowerDown'+s]=.28*(v.AA||0)
  out['mouthUpperUp'+s]=.16*(v.FV||0)
  out['mouthPress'+s]=.67*seal
  out['cheekSquint'+s]=.12*(signal?.level||0)
 }
 for(const key of ARKIT){
  const lips=/^(mouth|tongue|jaw)/.test(key)
  const useLive=Number.isFinite(live[key])&&(!lips||!signal?.vocalOnly)
  out[key]=cap((useLive?live[key]:out[key]||0)*(lips?weight:1))
 }
 return out
}

// Landmark coordinates relative to the head centre, measured in head radii.
// Delta fields are local support functions, never translated copies of a face.
function fields(x,y,z){
 const a=Math.abs(x),s=x>=0?'Left':'Right',k=x>=0?1:-1
 const mask=(u,v,w,h)=>Math.exp(-((x-u)**2/(w*w)+(y-v)**2/(h*h)))*cap((z+.14)/.48)
 const lip=mask(0,-.43,.42,.13),lower=lip*cap((-y-.41)*28+.26),upper=lip-lower
 const corner=mask(.32*k,-.43,.19,.15),chin=mask(0,-.62,.65,.31)*cap((-y-.384)*13)
 const brow=mask(.34*k,.26,.29,.12),eye=mask(.36*k,.09,.23,.124)
 const cheek=mask(.46*k,-.24,.23,.25),nose=mask(.145*k,-.244,.125,.11)
 const iris=mask(.36*k,.072,.126,.094)
 const close=eye*T.MathUtils.clamp((.078-y)*1.12,-.098,.088)
 return {
  jawOpen:[0,-.24*chin-.044*lower,-.043*chin],jawLeft:[.097*chin,0,0],jawRight:[-.097*chin,0,0],jawForward:[0,0,.094*chin],
  mouthClose:[0,.09*(lower-upper),.01*lip],mouthFunnel:[-.27*x*lip,.056*(upper-lower),.12*lip],
  mouthPucker:[-.42*x*lip,0,.16*lip],mouthLeft:[.095*lip,0,0],mouthRight:[-.095*lip,0,0],
  mouthRollUpper:[0,-.036*upper,-.065*upper],mouthRollLower:[0,.036*lower,-.065*lower],
  mouthShrugLower:[0,.07*lower,.039*lower],mouthShrugUpper:[0,.07*upper,.039*upper],
  ['mouthSmile'+s]:[k*.085*corner,.126*corner,.014*corner],['mouthFrown'+s]:[0,-.102*corner,0],
  ['mouthDimple'+s]:[.06*k*corner,0,-.03*corner],['mouthStretch'+s]:[.097*k*corner,0,0],
  ['mouthPress'+s]:[0,.045*(lower-upper),-.027*lip],['mouthLowerDown'+s]:[0,-.093*lower,0],
  ['mouthUpperUp'+s]:[0,.089*upper,0],tongueOut:[0,-.013*lower,.145*lower*cap(1-a*5)],
  ['eyeBlink'+s]:[0,close,.007*eye],['eyeWide'+s]:[0,-close*.65,0],['eyeSquint'+s]:[0,close*.56+.03*eye,0],
  ['eyeLookUp'+s]:[0,.045*iris,0],['eyeLookDown'+s]:[0,-.045*iris,0],['eyeLookIn'+s]:[-k*.048*iris,0,0],['eyeLookOut'+s]:[k*.048*iris,0,0],
  browInnerUp:[0,.105*brow*cap((.46-a)*4),0],['browOuterUp'+s]:[0,.11*brow*cap((a-.16)*4),0],
  ['browDown'+s]:[0,-.083*brow,0],['cheekSquint'+s]:[0,.056*cheek,.024*cheek],
  cheekPuff:[k*.054*cheek,0,.065*cheek],['noseSneer'+s]:[.02*k*nose,.046*nose,.013*nose]
 }
}

// Sparse CPU shape buffers avoid a dense 52-layer GPU texture for the entire
// body when the input is a single unrigged scan with hundreds of thousands of vertices.
export function faceDriver(root,meshes,center,r,bindings=new Map()){
 const native=new Set(),created=new Set(),batches=[]
 const inv=new T.Matrix4().copy(root.matrixWorld).invert(),p=new T.Vector3(),v=new T.Vector3()
 const borrowed=new Set()
 for(const mesh of meshes){
  const simple=[]
  for(const [name,index] of Object.entries(mesh.morphTargetDictionary||{})){
   const ch=channel(name)
   if(ch){simple.push([index,ch,1]);native.add(ch)}
  }
  for(const binding of bindings.get(mesh)||[]){simple.push(binding);native.add(binding[1])}
  if(simple.length)batches.push(values=>{
   for(const [idx,key,scale] of simple)mesh.morphTargetInfluences[idx]=cap((values[key]||0)*scale)
  })
 }
 for(const mesh of meshes){
  const label=mesh.name+' '+mesh.material?.name
  if(native.size===52||/hair|cloth|dress|shirt|suit|coat|glasses|shoe|brow|lash/i.test(label))continue
  if(borrowed.has(mesh.geometry))mesh.geometry=mesh.geometry.clone()
  borrowed.add(mesh.geometry)
  const geo=mesh.geometry,attr=geo.attributes.position
  const toRoot=new T.Matrix4().multiplyMatrices(inv,mesh.matrixWorld)
  const back=new T.Matrix3().setFromMatrix4(toRoot.clone().invert())
  const sparse=new Map(),orig=[],indices=[]
  for(let i=0;i<attr.count;i++){
   p.fromBufferAttribute(attr,i).applyMatrix4(toRoot).sub(center).divideScalar(r)
   if(p.z<-.12||p.z>1.91||Math.abs(p.x)>1.05||p.y<-.99||p.y>.54)continue
   const j=indices.length
   indices.push(i)
   orig.push(attr.getX(i),attr.getY(i),attr.getZ(i))
   for(const [name,xyz] of Object.entries(fields(p.x,p.y,p.z))){
    if(native.has(name))continue
    v.fromArray(xyz)
    if(v.lengthSq()<.00000004)continue
    v.multiplyScalar(r).applyMatrix3(back)
    if(!sparse.has(name))sparse.set(name,[])
    sparse.get(name).push(3*j,v.x,v.y,v.z)
    created.add(name)
   }
  }
  if(!sparse.size)continue
  const neutral=new Float32Array(orig),live=neutral.slice()
  const shapes=[...sparse].map(([name,buf])=>[name,new Float32Array(buf)])
  batches.push(values=>{
   live.set(neutral)
   for(const [key,buf] of shapes){
    const w=values[key]||0
    if(w<.001)continue
    for(let i=0;i<buf.length;i+=4){
     const n=buf[i]
     live[n]+=w*buf[i+1];live[n+1]+=w*buf[i+2];live[n+2]+=w*buf[i+3]
    }
   }
   for(let j=0;j<indices.length;j++)attr.setXYZ(indices[j],live[j*3],live[j*3+1],live[j*3+2])
   attr.needsUpdate=true
  })
 }
 return {native:[...native],generated:[...created],apply(values){for(const update of batches)update(values)}}
}
