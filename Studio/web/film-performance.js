import * as T from 'three'
import {contribution as k,temperaments,clamp} from './film-score.mjs'
const rigs=new WeakMap()
const point=o=>o.getWorldPosition(new T.Vector3())
function rig(model){
 if(rigs.has(model))return rigs.get(model)
 const bones={},faces=[]
 model.traverse(o=>{
  if(o.isBone)bones[o.name.replace(/^mixamorig:?/,'')]=o
  if(o.isMesh&&o.morphTargetDictionary)faces.push(o)
 })
 const head=bones.Head||bones.head||bones.neck_01
 const chest=bones.Spine2||bones.chest||bones.spine_03||bones.spine||bones.Spine
 const tears=[]
 if(head){
  // Infer the lower eyelid from vertices displaced by the blink target.
  head.updateWorldMatrix(true,false)
  for(const s of [-1,1]){
   const side=s<0?'Right':'Left'
   let chosen,weight=0
   for(const mesh of faces){
    const index=mesh.morphTargetDictionary['eyeBlink'+side]??mesh.morphTargetDictionary['blink.'+side[0]]
    const g=mesh.geometry,d=g.morphAttributes.position?.[index]
    if(!d)continue
    mesh.updateWorldMatrix(true,false)
    mesh.skeleton?.update()
    const v=new T.Vector3(),mean=new T.Vector3()
    let sum=0
    for(let i=0;i<d.count;i++){
     const a=Math.hypot(d.getX(i),d.getY(i),d.getZ(i))
     if(a<.00001)continue
     mesh.getVertexPosition(i,v)
     mean.addScaledVector(v,a);sum+=a
    }
    if(sum>weight){chosen=mesh.localToWorld(mean.divideScalar(sum));weight=sum}
   }
   if(!chosen)continue
   const scale=head.getWorldScale(new T.Vector3()).x
   const holder=new T.Group()
   holder.position.copy(head.worldToLocal(chosen))
   holder.scale.setScalar(1/scale)
   holder.quaternion.copy(head.getWorldQuaternion(new T.Quaternion()).invert().multiply(model.getWorldQuaternion(new T.Quaternion())))
   const glint=new T.Mesh(new T.SphereGeometry(.0034,12,8),new T.MeshPhysicalMaterial({color:0xb8e6ff,roughness:.08,transparent:true,opacity:.76,depthWrite:false,clearcoat:1}))
   const drop=glint.clone();drop.material=glint.material.clone()
   glint.scale.set(1.7,.35,.64)
   glint.position.set(.007*s,-.005,.006)
   holder.add(glint,drop);head.add(holder);tears.push({holder,drop,s})
  }
 }
 const value={head,chest,bones,faces,tears};rigs.set(model,value);return value
}
export function performEmotion(model,frame){
 if(!model||!frame)return ()=>{}
 const {head,chest,bones,faces,tears}=rig(model)
 const {tracks:a,t,beat,personality,solo}=frame
 const undo=[]
 function rotate(bone,x,y,z){
  if(!bone)return
  const rest=bone.quaternion.clone()
  undo.push(()=>bone.quaternion.copy(rest))
  const basis=bone.parent.getWorldQuaternion(new T.Quaternion())
  const delta=new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
  bone.quaternion.premultiply(basis.clone().invert().multiply(delta).multiply(basis))
 }
 const [,range,dip,turn,pace]=temperaments[personality]||['',1,0,0,1]
 const sad=k(a.face,'sad'),longing=k(a.face,'longing'),anger=k(a.face,'angry'),joy=k(a.face,'joy'),pain=k(a.face,'despair')
 const stress=anger+pain,quiet=sad+longing
 const horizontal=k(a.eyes,'left')-k(a.eyes,'right'),vertical=k(a.eyes,'down')-k(a.eyes,'up')
 const wave=Math.sin(beat*Math.PI*.5*pace)
 const still=k(a.body,'still')
 const sway=(1-still)*(k(a.body,'sway')*.066+turn*.17)*wave
 const nod=k(a.body,'accent')*.063*Math.sin(beat*Math.PI*2)+k(a.body,'lean')*.16
 rotate(chest,nod+dip*.25+quiet*.041,.44*sway,-sway)
 rotate(head,dip+.32*vertical+sad*.13-longing*.06+anger*.055+stress*.022*Math.sin(t*7),.55*horizontal+turn*Math.sin(t*.87),-.44*sway+quiet*.07)
 if(!solo){
  for(const s of [-1,1]){
   const side=s>0?'Left':'Right',suffix=s>0?'L':'R'
   const arm=bones[side+'Arm']||bones['upper_arm.'+suffix]||bones['upperarm_'+suffix.toLowerCase()]
   const elbow=bones[side+'ForeArm']||bones['forearm.'+suffix]||bones['lowerarm_'+suffix.toLowerCase()]
   const spread=range*(.26*k(a.hands,'soft')+.62*k(a.hands,'open')+.94*k(a.hands,'wide')+1.35*k(a.hands,'high'))
   const hand=s<0?k(a.hands,'heart'):0
   rotate(arm,-.58*hand,0,s*(spread-.26*hand))
   rotate(elbow,-.79*hand,-.47*s*hand,.16*s*spread)
  }
 }
 const tremble=(.56+.44*Math.sin(t*41))*(pain+.36*sad)
 for(const o of faces){
  const put=(n,v,signed=false)=>{
   const i=o.morphTargetDictionary[n]
   if(i===undefined||!v)return
   const arr=o.morphTargetInfluences,old=arr[i]
   undo.push(()=>arr[i]=old);arr[i]=clamp(old+v,signed?-1:0,1)
  }
  put('browInnerUp',.52*quiet+.78*pain)
  put('browRaise',.46*quiet+.65*pain-.28*anger,true)
  put('smile',.76*joy);put('cheekLift',.35*joy)
  put('gazeLR',horizontal*.64,true);put('gazeUD',-vertical*.56,true)
  put('jawOpen',.033*tremble)
  for(const side of ['Left','Right']){
   const s=side==='Left'?1:-1
   put('browDown'+side,anger*.75)
   put('mouthSmile'+side,.72*joy)
   put('mouthFrown'+side,.46*sad+.36*pain+.14*tremble)
   put('mouthLowerDown'+side,.1*tremble)
   put('eyeSquint'+side,.38*anger+.19*joy)
   put('eyeLookIn'+side,Math.max(0,-s*horizontal)*.65)
   put('eyeLookOut'+side,Math.max(0,s*horizontal)*.65)
   put('eyeLookDown'+side,Math.max(0,vertical)*.65)
   put('eyeLookUp'+side,Math.max(0,-vertical)*.65)
   put('squint.'+side[0],.25*anger)
  }
 }
 for(const {holder,drop,s} of tears){
  const moisture=clamp(sad+pain+longing*.36)
  const u=(t*.22+.26*s+1)%1
  holder.visible=moisture>.16
  drop.position.set(s*(.012+.006*u),-.008-.053*u,.006-.013*u*u)
  drop.scale.y=1+.8*Math.sin(u*Math.PI)
  drop.material.opacity=clamp((moisture-.38)*1.6)*Math.sin(u*Math.PI)
  undo.push(()=>holder.visible=false)
 }
 return ()=>{for(let i=undo.length-1;i>=0;i--)undo[i]()}
}
