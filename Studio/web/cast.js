import * as T from 'three'
// Orthographic landmarks at 250 units per metre, measured on the supplied meshes.
// Name, file, head top, fixed collar, pivot depth, minimum face depth,
// screen-left eye, screen-right eye, eye radii, mouth centre and half width.
const tiny='tiny_planet_friends_3d-',wing='wings_of_freedom-'
export const cast=[
 ['Affe',tiny+'animal-4054',32,165,0,29,131,104,169,104,11,11,150,144,24],
 ['Löwe',tiny+'animal-4056',55,222,0,35,116,155,181,155,15,14,147,188,12],
 ['Weihnachtskind',tiny+'boy-3198',20,181,0,30,113,122,178,134,14,15,143,153,16],
 ['Weihnachtsmann',tiny+'christmas-3142',32,184,0,51,130,119,182,117,10,9,156,141,13],
 ['Welpe',tiny+'dog-2978',73,218,3,44,114,163,181,164,18,17,148,196,20],
 ['Faultier',tiny+'sloth-4187',82,209,0,45,109,147,175,148,9,9,139,168,14],
 ['Stern',tiny+'star-3034',43,215,34,19,106,148,194,148,11,10,150,162,17],
 ['Tiger',tiny+'tiger-3541',78,226,0,32,118,164,182,164,17,14,150,187,9],
 ['Schneetiger',tiny+'tiger-3542',18,131,0,25,121,84,176,83,12,10,149,115,16],
 ['Eisbär',wing+'bear-3111',17,136,0,25,135,90,183,96,7,9,157,118,11],
 ['Rentier',wing+'noel-3014',45,189,4,36,126,139,183,137,9,13,158,171,17],
 ['Untoter','pixellabs-undead-3417',56,129,8,7,123,91,139,88,5,4,134,107,7],
 ['Voodoo-Puppe','pixellabs-voodoo-doll-3706',79,219,-27,0,115,173,164,164,19,19,141,201,30],
 ['Zombie','pixellabs-zombie-3403',30,155,0,14,111,95,170,103,19,18,138,139,27]
]
const profiles=fetch(new URL('./oral.json',import.meta.url)).then(r=>r.json())
// The eyelid shader only bends the lids. Oral surfaces are skinned meshes.
const shared=`
uniform vec4 eyeA,eyeB,expression,voice;

uniform float front,lidArc;
varying vec3 restPoint; varying float lidMask;
`
const vertex=`
#include <begin_vertex>
restPoint=vec3(position.x*250.+150.,300.-position.y*250.,position.z*250.);
lidMask=lidInfluence;
`
const lidBend=`
#include <skinning_vertex>
vec4 eye=restPoint.x<(eyeA.x+eyeB.x)*.5?eyeA:eyeB;
float closed=restPoint.x<(eyeA.x+eyeB.x)*.5?expression.x:expression.y;
vec2 coord=(restPoint.xy-eye.xy)/eye.zw;
float lid=closed*lidMask;
transformed.y+=lid*eye.w*(lidArc+expression.w*.09)*(.5-coord.x*coord.x)/250.;
`
const shade=`
vec2 facePoint=restPoint.xy;
float facing=smoothstep(front-5.,front+5.,restPoint.z);
vec4 eyelid=facePoint.x<(eyeA.x+eyeB.x)*.5?eyeA:eyeB;
float blink=facePoint.x<(eyeA.x+eyeB.x)*.5?expression.x:expression.y;
vec2 ec=(facePoint-eyelid.xy)/eyelid.zw;
float shadeLid=smoothstep(.74,.97,blink)*smoothstep(.7,.95,lidMask)*(1.-smoothstep(.88,1.16,length(ec)));
if(voice.w<-.5 && length(ec)<1.64 && diffuseColor.g>diffuseColor.r*1.12)
 shadeLid=max(shadeLid,smoothstep(.65,.94,blink));
outgoingLight=mix(outgoingLight,vec3(.023,.011,.014),shadeLid*facing);
#include <opaque_fragment>
`
export async function loadGuest(loader,entry){
 const [name,file,top,neck,depth,front,ax,ay,bx,by,ex,ey,mx,my,mw]=entry
 const cfg=(await profiles)[file]
 const {scene}=await loader.loadAsync('../../characters/Articulated/'+file+'.glb')
 const [lipX,lipY,width]=cfg.mouth
 const [lx,ly,rx,ry,radiusX,radiusY]=cfg.eyes
 const animal=cfg.kind==='muzzle'||cfg.kind==='lion'
 const stiff=cfg.kind==='stitch'||cfg.kind==='skull'
 const mesh=scene.getObjectByName('GuestSurface')
 if(!mesh?.isSkinnedMesh)throw Error('Gesichtsrig fehlt – '+file)
 const g=mesh.geometry,m=mesh.material
 const bones=Object.fromEntries(mesh.skeleton.bones.map(b=>[b.name,b]))
 const inside=['Maxilla','Mandible','Tongue'].map(id=>scene.getObjectByName(id))
 const cavity=scene.getObjectByName('OralCavity')
 // Bake soft contact shadows into the lining and enamel in bind space.
 for(const part of [...inside,cavity]){
  const attr=part.geometry.attributes.position
  const colors=[]
  for(let i=0;i<attr.count;i++){
   const x=(attr.getX(i)*250+150-lipX)/width
   const depth=(cfg.surface-attr.getZ(i)*250-cfg.drop*x*x)/width
   const light=part===cavity?.13+.61*Math.exp(-4*Math.abs(depth)):
    part===inside[2]?.42+.6*T.MathUtils.smoothstep(.64-depth,0,.32):
    (.45+.43*T.MathUtils.smoothstep(.41-depth,0,.13))*(1-.63*x*x)
   colors.push(light,light,light)
  }
  part.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  part.material.vertexColors=true
  part.material.side=T.DoubleSide
  part.material.roughness=part===cavity?1:.56
 }
 const rest=Object.fromEntries(mesh.skeleton.bones.map(b=>[b.name,b.position.clone()]))
 const move=(id,x,y,z)=>{
  const p=rest[id]
  bones[id].position.set(p.x+x/250,p.y+y/250,p.z+z/250)
 }
 g.computeBoundingBox()
 const star=file.endsWith('3034'),hood=file.endsWith('3417'),doll=file.endsWith('3706')
 const pitchAxis=new T.Vector3(1,0,0),dollPivot=new T.Vector3(0,-16,41),pivotDelta=new T.Vector3()
 const cx=(ax+bx)/2-150,span=neck-top
 if(file.endsWith('4054'))m.color.multiplyScalar(1.7)
 const influence=new Float32Array(g.attributes.position.count)
 const ids=mesh.skeleton.bones.map(b=>b.name.startsWith('Lid'))
 const {skinIndex,skinWeight}=g.attributes
 if(doll){
  // Keep the skull and stitched lower lip together. The original neck fade
  // crosses the cheek and bow; transfer only the residual Fixed influence.
  const fixed=mesh.skeleton.bones.indexOf(bones.Fixed),head=mesh.skeleton.bones.indexOf(bones.Head)
  const bowMask=new Uint8Array(await (await fetch(new URL('./doll-bow.bin',import.meta.url))).arrayBuffer())
  const pos=g.attributes.position
  if(bowMask.length!==pos.count)throw Error('Gewichte der Voodoo-Puppe passen nicht zum Modell')
  for(let i=0;i<pos.count;i++){
   const x=150+250*pos.getX(i),y=300-250*pos.getY(i),z=250*pos.getZ(i)
   // The shoulder pin and sleeve must never inherit head or jaw rotation.
   if(bowMask[i]===255){
    skinIndex.setXYZW(i,fixed,0,0,0)
    skinWeight.setXYZW(i,1,0,0,0)
    continue
   }
   if(bowMask[i]){
    const pin=bowMask[i]/255
    let slot=0
    for(let k=0;k<4;k++){
     if(skinIndex.getComponent(i,k)===fixed){slot=k;break}
     if(skinWeight.getComponent(i,k)<skinWeight.getComponent(i,slot))slot=k
    }
    const add=skinWeight.getComponent(i,slot)*(1-pin)
    for(let k=0;k<4;k++)skinWeight.setComponent(i,k,skinWeight.getComponent(i,k)*(1-pin))
    skinIndex.setComponent(i,slot,fixed)
    skinWeight.setComponent(i,slot,add+pin)
    continue
   }
   if(x>=199||y>=221)continue
   const bow=T.MathUtils.smoothstep(z,11,22)*T.MathUtils.smoothstep(y+.08*(x-140),204,212)
   const follow=(1-T.MathUtils.smoothstep(y,203,221))*(1-bow)*(1-T.MathUtils.smoothstep(x,191,199))
   let anchor=-1,target=-1,empty=-1
   for(let k=0;k<4;k++){
    const id=skinIndex.getComponent(i,k)
    if(!skinWeight.getComponent(i,k))empty=k
    else if(id===fixed)anchor=k
    else if(id===head)target=k
   }
   if(anchor<0)continue
   const w=skinWeight.getComponent(i,anchor)
   if(follow===1){skinIndex.setComponent(i,anchor,head);continue}
   if(target<0)target=empty
   if(target<0)continue
   skinIndex.setComponent(i,target,head)
   skinWeight.setComponent(i,target,skinWeight.getComponent(i,target)+w*follow)
   skinWeight.setComponent(i,anchor,w*(1-follow))
  }
 }
 for(let i=0;i<influence.length;i++){
  for(let k=0;k<4;k++)if(ids[skinIndex.getComponent(i,k)])influence[i]+=skinWeight.getComponent(i,k)
 }
 g.setAttribute('lidInfluence',new T.BufferAttribute(influence,1))
 const u={front,eyeA:new T.Vector4(lx,ly,radiusX,radiusY),eyeB:new T.Vector4(rx,ry,radiusX,radiusY),
  lidArc:cfg.arc,
  expression:new T.Vector4(),voice:new T.Vector4()}
 const uniforms=Object.fromEntries(Object.entries(u).map(([k,value])=>[k,{value}]))
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms)
  shader.vertexShader="attribute float lidInfluence;\n"+shared+shader.vertexShader.replace('#include <begin_vertex>',vertex).replace('#include <skinning_vertex>',lidBend)
  shader.fragmentShader=shared+shader.fragmentShader.replace('#include <opaque_fragment>',shade)
 }
 m.customProgramCacheKey=()=> 'guest-articulation-v3'
 scene.traverse(o=>{if(o.isMesh)o.frustumCulled=false})
 const scale=2.1/g.boundingBox.max.y
 scene.scale.setScalar(scale)
 scene.position.y=.006
 const unit=scale/250
 const center=(300-(ay+by+my)/3)*unit
 const close=Math.max(2.2*span,2.1*(bx-ax+ex*3))*unit+g.boundingBox.max.z*scale
 const angles=new T.Euler()
 const cap=x=>T.MathUtils.clamp(x,0,1)
 return {scene,name,frame(cam){
  if(cam===2)return [1.05,4.35,0]
  return cam===0?[center,close,cx*unit]:[Math.min(1.63,(center+1.23)*.5),Math.max(2.65,close*1.25),cx*unit*.55]
 },pose(q,lateral,weights,lookup,mode,signal){
  const channel=n=>signal?.regions?.[n]||0
  const avg=n=>(channel(n+'Left')+channel(n+'Right'))*.5
  const offset=channel('mouthLeft')-channel('mouthRight')
  const puff=channel('cheekPuff')
  const v=k=>weights[lookup[k]]||0
  const laugh=mode==='Laugh'
  const seal=cap(v('MBP')),round=cap(v('O')+v('U')),spread=cap(v('I')+.72*v('E'))
  const soundOpen=cap(v('jawOpen')+.82*v('AA')+.54*v('O')+.29*v('E')+.17*(v('U')+v('I'))+.24*(v('L')+v('TD')+v('KG'))+.11*(v('SZ')+v('FV')))*(1-seal)
  const boost=(cfg.gain-1)*.52+(animal?.18:.12)
  const jaw=soundOpen*(1+boost)/(1+boost*soundOpen)
  const smile=cap(v('smile')+(laugh?.22*jaw:0))
  const cheek=cap(v('cheekLift')+.47*smile+.12*jaw)
  const lids=[]
  for(const [side,sign] of [['R',-1],['L',1]]){
   const suffix=sign>0?'Left':'Right'
   const delta=n=>channel(n+suffix)-avg(n)
   const localSmile=v('smile')+delta('mouthSmile')-delta('mouthFrown')+.25*delta('mouthDimple')+(laugh?.22*jaw:0)
   const localCheek=cheek+delta('cheekSquint')
   const localBrow=v('browRaise')+delta('browOuterUp')-delta('browDown')
   const blink=cap(v('blink.'+side))
   const squeeze=cap(.42*v('squint.'+side)+cfg.lift*cheek)
   const shut=blink+(1-blink)*squeeze
   lids.push(shut)
   const upper=bones['LidUpper_'+side],lower=bones['LidLower_'+side]
   const eye=bones['Eye_'+side]
   eye.scale.y=1-.71*blink*blink+.09*(1-blink)*channel('eyeWide'+suffix)
   upper.scale.y=1-.99*shut
   lower.scale.y=1-.97*shut
   // Upper lids travel farther. Cheeks push the lower lids up with a smile.
   const seamY=radiusY*(.22*squeeze-.1*blink-.46*blink*(1-blink))
   move('LidUpper_'+side,0,seamY-.055*radiusY*shut*(1-shut),-.022*radiusY*blink)
   move('LidLower_'+side,0,seamY+.037*radiusY*shut*(1-shut),-.022*radiusY*blink)
   const gaze=(1-blink)*(stiff?.07:.135)
   move('Eye_'+side,radiusX*gaze*v('gazeLR'),radiusY*gaze*v('gazeUD'),0)
   move('Brow_'+side,sign*radiusX*.04*localSmile,radiusY*(.24*localBrow+.12*localSmile-.035*blink),0)
   move('Cheek_'+side,sign*radiusX*(.12*localSmile+.046*jaw+.12*puff),radiusY*cfg.lift*localCheek,radiusY*(.08*localCheek+.18*puff))
   move('Corner_'+side,width*.14*offset+sign*width*(.13*localSmile+.12*(spread+delta('mouthStretch'))*cfg.purse-.23*round*cfg.purse+.035*jaw),
    width*(cfg.lift*localSmile-.078*jaw),width*(.08*round*cfg.purse-.12*localSmile-.047*jaw-.055*channel('mouthDimple'+suffix)))
  }
  move('Nose',.035*width*(channel('noseSneerLeft')-channel('noseSneerRight')),width*(.026*cheek+.05*avg('noseSneer')),.034*width*v('nasalFlare'))
  bones.Nose.scale.x=1+.065*v('nasalFlare')
  const travel=cfg.travel
  bones.Jaw.rotation.x=cfg.angle*jaw
  move('Jaw',width*.12*(channel('jawLeft')-channel('jawRight')),-travel*.23*jaw,width*.1*channel('jawForward'))
  // Teeth retract slightly on closure. Tongue tip articulates independently of the jaw.
  const tip=cap(v('L')+.84*v('TD')+.42*v('SZ')+.16*v('I')+.09*v('E'))
  const dorsum=cap(v('KG')+.52*v('I')+.26*v('E'))
  const milk=cfg.teeth==='milk',cloth=cfg.teeth==='cloth'
  const exposure=T.MathUtils.smoothstep(jaw,.015,.32)
  for(const part of inside)part.visible=jaw>.015
  bones.LowerTeeth.scale.x=cloth?.63:.81
  bones.UpperTeeth.scale.x=cloth?.88:.98
  bones.LowerTeeth.scale.y=.25+.75*exposure
  bones.UpperTeeth.scale.y=.25+.75*exposure
  move('UpperTeeth',0,travel*(.23-(milk?.09:.13)*jaw+.04*round+(cloth?.12:0)),0)
  move('LowerTeeth',0,-travel*(.12+.05*jaw+(cloth?.115:milk?.21:0)),width*(cloth?-.14:-.058))
  move('TongueRoot',0,travel*((milk?.075:cloth?.125:.135)*jaw+.13*dorsum-.08*round),width*(.045*jaw-.058*round))
  move('TongueTip',0,travel*(.155*jaw+.39*tip+.05*smile),width*(.049*tip+.023*smile))
  bones.TongueTip.rotation.x=-.29*tip
  bones.TongueRoot.scale.y=1+(cloth?.95:milk?.86:.72)*jaw
  bones.TongueRoot.scale.x=1+.1*smile-.16*round
  const forward=width*(.18*round-.04*spread)*cfg.purse
  move('LipUpper',width*.13*offset,width*(.06*avg('mouthUpperUp')+.04*channel('mouthShrugUpper')- .03*channel('mouthRollUpper')+(animal?.032:.063)*jaw+.032*smile-.045*seal+.021*v('SZ')),forward)
  move('LipLower',width*.13*offset,width*(-.06*avg('mouthLowerDown')+.04*channel('mouthShrugLower')+.03*channel('mouthRollLower')+.078*v('FV')+.043*seal-.023*jaw+.02*v('TD')),forward-.042*width*v('FV'))
  for(const id of ['LipUpper','LipLower'])bones[id].scale.x=1+(.11*spread-.17*round)*cfg.purse+.055*smile
  u.expression.set(lids[0],lids[1],v('browRaise'),smile)
  u.voice.set(jaw,round*cfg.purse,seal,cfg.kind==='muzzle'?1:cfg.kind==='skull'?-1:0)
  angles.setFromQuaternion(q,'YXZ')
  const limit=star?.17:hood?.21:doll?.32:.44
  angles.set(limit*Math.tanh(.75*angles.x/limit)-(laugh?.055*jaw:0),limit*1.25*Math.tanh(.8*angles.y/(limit*1.25)),limit*.82*Math.tanh(.8*angles.z/(limit*.82)),'YXZ')
  bones.Head.quaternion.setFromEuler(angles)
  if(doll){
   // Shift the pitch pivot towards the jaw without moving the staff or torso.
   pivotDelta.copy(dollPivot).applyAxisAngle(pitchAxis,angles.x)
   move('Head',lateral/unit*.5,dollPivot.y-pivotDelta.y,dollPivot.z-pivotDelta.z)
  }else move('Head',lateral/unit*(star?.28:.65),0,0)
 },dispose(){
  scene.traverse(o=>{if(o.isMesh&&o!==mesh){o.skeleton?.dispose();o.geometry.dispose();o.material.dispose()}})
  mesh.skeleton.dispose();g.dispose();for(const t of new Set(Object.values(m)))if(t?.isTexture){t.dispose();t.source.data?.close?.()}
  m.dispose()
 }}
}



