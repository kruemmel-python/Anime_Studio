import {breakdance} from './breakdance.js'
import {ribbonDance} from './ribbon-dance.js'
import {armDance} from './arm-dance.js'
import {waistRig,danceCurve} from './waist.js'
import * as T from 'three'
import {phoenixDynamics} from './flow.js'
import steps from './steps.js'

const V=T.Vector3,Q=T.Quaternion,tau=2*Math.PI
const looks={
 varek:['Nachtgarde','Eisenkrone','Polarstern'],
 veyra:['Roter Samt','Dornenkönigin','Sternenlicht'],
 phoenix:['Glutleder','Ascheflügel','Feuerfalter']
}
const colors=[
 [0x17161d,0xc41229,0xf6f1ea],
 [0x090a10,0x640417,0xc9d1db],
 [0xf8f4ef,0xf0173a,0x161320]
]
function item(parent,geo,mat,x=0,y=0,z=0){
 const obj=new T.Mesh(geo,mat)
 obj.position.set(x,y,z);parent.add(obj);return obj
}
const metal=(color,m=.56,r=.32)=>new T.MeshStandardMaterial({color,metalness:m,roughness:r})
function pipe(parent,points,material,r){
 return item(parent,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new V(...p))),32,r,8),material)
}
function socket(bone,point){
 const node=new T.Group()
 node.matrix.copy(bone.matrixWorld).invert().multiply(new T.Matrix4().makeTranslation(...point))
 node.matrix.decompose(node.position,node.quaternion,node.scale)
 bone.add(node);return node
}
function headset(scene){
 const holder=socket(scene.getObjectByName('head'),[0,1.74,0])
 const black=metal(0x12121a),silver=metal(0xdddde4)
 pipe(holder,[[-.137,.148,.023],[-.144,.11,.08],[-.109,.079,.157],[-.043,.071,.176]],black,.005)
 for(const [x,y,z,r,m] of [[-.137,.148,.023,.024,black],[-.142,.148,.031,.019,silver],[-.042,.071,.176,.015,black]]){
  item(holder,new T.SphereGeometry(r,20,14),m,x,y,z)
 }
 return holder
}
function accessories(scene,id,style){
 const [base,red,trim]=colors[style].map(c=>metal(c))
 const steel=metal(0xf4f3f0,.72),black=metal(0x111117,.19)
 const groups=[]
 for(const s of [-1,1]){
  const arm=scene.getObjectByName('upper_arm'+(s>0?'L':'R'))
  const group=new T.Group();arm.add(group);groups.push(group)
  const r=id==='varek'?.077:id==='veyra'?.066:.057
  const band=(y,h,m,scale=1)=>item(group,new T.CylinderGeometry(r*scale*.96,r*scale,h,44),m,0,y,0)
  if(style===0){
   band(.093,.071,black);band(.065,.009,red,1.02);band(.125,.006,steel)
   for(let j=0;j<14;j++){
    const a=tau*j/14
    item(group,new T.OctahedronGeometry(.012),steel,r*Math.cos(a),.094,r*Math.sin(a))
   }
  }else if(style===1){
   band(.065,.096,base,1.1);band(.106,.011,red,1.11)
   item(group,new T.SphereGeometry(r*1.22,32,20),black,0,.014).scale.y=.86
   for(let j=0;j<10;j++){
    const a=j*tau/10
    const dir=new V(Math.cos(a),-.65,Math.sin(a)).normalize()
    const spike=item(group,new T.ConeGeometry(.017,j%2?.052:.082,7),j%2?red:steel)
    spike.position.copy(dir).multiplyScalar(r*1.3+.012)
    spike.quaternion.setFromUnitVectors(new V(0,1,0),dir)
   }
  }else{
   band(.094,.085,trim);band(.058,.024,red,1.04);band(.114,.026,base,1.03)
   for(let j=0;j<3;j++){
    const fin=item(group,new T.TorusGeometry(r+.01+j*.004,.006,8,48),j===1?red:base,0,.014+j*.022)
    fin.rotation.x=Math.PI*.5+.32*s
   }
  }
 }
 const phoenix=id==='phoenix'
 const y=phoenix?1.39:id==='veyra'?1.214:1.174
 const waist=socket(scene.getObjectByName(phoenix?'pelvis':id==='varek'?'LowerBack':'Waist'),[phoenix?.057:0,y,phoenix?.006:0])
 groups.push(waist)
 const width=phoenix?.129:id==='veyra'?.131:.146
 const depth=phoenix?.134:id==='veyra'?.108:.126
 for(const [h,sz,m] of [[0,.047,style===2?red:black],[.024,.005,trim],[-.024,.005,trim]]){
  item(waist,new T.CylinderGeometry(1,1,sz,64),m,0,h).scale.set(width,1,depth)
 }
 if(id==='veyra'){
  // Suspended diamond drops on both sides of Veyra's clasp.
  for(const s of [-1,1])for(let i=1;i<=3;i++){
   const a=i*.19
   item(waist,new T.OctahedronGeometry(.012),i===2?red:steel,s*width*Math.sin(a),0,depth*Math.cos(a)).scale.y=1.6
  }
 }else if(id==='varek'){
  for(const side of [-1,1])for(let i=0;i<3;i++){
   const a=.27+i*.21
   const plate=item(waist,new T.BoxGeometry(.022,.038,.009),i===1?red:trim,side*width*Math.sin(a),0,depth*Math.cos(a))
   plate.rotation.y=side*a
  }
 }else{
  for(const side of [-1,1])for(let i=0;i<3;i++){
   const fin=item(waist,new T.OctahedronGeometry(.018),i===1?trim:red,side*(.033+i*.015),.013+i*.005,depth-.003*i)
   fin.scale.set(.55,2-i*.29,.38);fin.rotation.z=-side*(.94+.23*i)
  }
 }
 const clasp=item(waist,new T.OctahedronGeometry(.04),style===1?red:trim,0,0,depth)
 clasp.scale.set(1,.87,.38)
 if(style!==2){
  for(const s of style===0?[-1]:[-1,1]){
   const links=23
   for(let j=0;j<=links;j++){
    const t=j/links,a=.18+1.39*t,drop=Math.sin(Math.PI*t)
    const ring=item(waist,new T.TorusGeometry(.009,.0022,6,12),steel,s*(width+.042*drop)*Math.sin(a),-.015-.101*Math.sin(Math.PI*t), (depth+.045*drop)*Math.cos(a))
    ring.rotation.y=s*a;ring.rotation.x=j%2?.9:0
   }
  }
 }
 return groups
}
function costumeMaterial(m,id,style){
 const [base,red,trim]=colors[style]
 const mat=m.clone()
 if(id==='phoenix'){
  // Keep the original UVs, normal map and luminance folds. Protect skin and hair.
  mat.customProgramCacheKey=()=> 'phoenixWear'+style
  mat.onBeforeCompile=shader=>{
   const palette=colors[style].map(c=>'vec3('+new T.Color(c).toArray().join(',')+')')
   shader.vertexShader='attribute float hairRegion; varying float keepHair; varying vec3 restPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrestPos=position; keepHair=hairRegion;')
   shader.fragmentShader='varying float keepHair; varying vec3 restPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    vec3 tex=diffuseColor.rgb;
    float cloth=smoothstep(.66,.88,1.-tex.g/max(.01,tex.r))*smoothstep(.045,.15,tex.r);
    float gold=smoothstep(.58,.85,1.-tex.b/max(.01,tex.g))*smoothstep(.18,.38,tex.g/max(.01,tex.r));
    float height=restPos.y;
    float hair=smoothstep(.03,.6,keepHair);
    float mask=(1.-hair)*(1.-smoothstep(1.76,1.80,height));
    float stripe=smoothstep(.12,.28,abs(restPos.x)) + .45*(1.-smoothstep(.01,.08,abs(height-1.17)));
    vec3 fabric=mix(${palette[0]},${palette[1]},${['.72*min(1.,stripe)','step(1.48,height)*.40','.95*min(1.,stripe)'][style]});
    vec3 tint=mix(fabric,${palette[2]},gold);
    diffuseColor.rgb=mix(tex,tint*(.16+.94*tex.r),mask*max(cloth,gold));
   `)
  }
 }else{
  const accent=['Elektrum','Sun gold','Peacock enamel','Lumin'].includes(m.name)
  const edge=['Obsidian','Graphit','Kette'].includes(m.name)
  mat.color.setHex(accent?(m.name==='Sun gold'||m.name==='Elektrum'?trim:red):edge?(style===2?trim:red):base)
  mat.roughness=style===0?.39:style===1?.32:.48
  mat.metalness=accent?.7:style===1?.45:.21
 }
 return mat
}
function wardrobe(scene,id){
 const parts=[]
 scene.getObjectByName(id[0].toUpperCase()+id.slice(1)).traverse(o=>{
  if(!o.isMesh||['Basalt','Opal','Nal'].includes(o.material.name))return
  parts.push({o,original:o.material,variants:[]})
 })
 const cache=colors.map((_,index)=>accessories(scene,id,index))
 cache.flat().forEach(g=>g.visible=false)
 return style=>{

  cache.forEach((list,k)=>list.forEach(g=>g.visible=k===style))
  for(const {o,original,variants} of parts){
   o.material=style<0?original:(variants[style]??=costumeMaterial(original,id,style))
  }
 }
}

// Sample the host's own rig so hand contacts and the cloth tracks survive the style changes.
function performance(scene,source,id,style,sing){
 const rock=style==='Rock',heavy=style==='Metal',alien=id==='varek'
 const duration=source.duration,frames=96
 const times=Array.from({length:frames+1},(_,i)=>duration*i/frames)
 const tracks=source.tracks.map(track=>track.clone())
 if(alien&&!sing){
  for(const [name,values] of Object.entries(steps)){
   if(name.includes('target'))continue
   const i=tracks.findIndex(t=>t.name===name)
   const Type=name.endsWith('position')?T.VectorKeyframeTrack:T.QuaternionKeyframeTrack
   const track=new Type(name,Array.from({length:49},(_,j)=>duration*j/48),values)
   if(i>=0)tracks[i]=track
   else tracks.push(track)
  }
 }
 for(const [idx,track] of tracks.entries()){
  if(!track.name.endsWith('.quaternion'))continue
  const name=track.name.split('.')[0],bone=scene.getObjectByName(name)
  if(!sing&&name!=='head'&&name!=='spine')continue
  const finger=alien&&/^(thumb|index|middle|ring|little)0([123])([LR])$/.exec(name)
  if(!bone||!finger&&!['head','spine','upper_armL','upper_armR','forearmL','forearmR'].includes(name))continue
  const side=name.endsWith('L')?1:-1
  if(sing&&!alien&&side<0&&name!=='head'&&name!=='spine')continue
  const parent=bone.parent.getWorldQuaternion(new Q()),inv=parent.clone().invert()
  const sampler=track.createInterpolant(),out=[]
  for(let i=0;i<=frames;i++){
   const t=tau*i/frames,beat=4*t
   const pulse=Math.sin(beat),sway=Math.sin(t),swing=Math.sin(2*t+.45)
   const hit=Math.sin(beat*2-.45),lift=(1+Math.cos(beat))/2
   const strength=sing?.58:1
   let x=0,y=0,z=0
   if(finger){
    const j=+finger[2]-1
    const order=['thumb','index','middle','ring','little'].indexOf(finger[1])
    const close=(1+Math.sin(2*t+side*.9-order*.15))*.5
    const curl=heavy?.43+.47*close:rock?.06+.52*close:.21*close
    if(order===0){
     x=.21*curl;y=side*.16*curl;z=-side*.08*curl
    }else{
     z=side*[.67,1.04,.52][j]*curl*(.74+.055*order)
     x=j===0?(order-2)*.028*(1-curl):0
    }
   }else if(name==='head'){
    x=(heavy?.16+.33*hit:rock?.08+.17*pulse:.075*Math.sin(beat-.4))*(sing&&!alien?.27:1)
    y=(heavy?.05:rock?.14:.24)*sway*strength
    z=(heavy?.05:rock?.1:.18)*swing*strength
   }else if(name==='spine'){
    // Veyra's original groove already has a counterturn in the ribcage.
    const blend=id==='veyra'&&!sing?.62:1
    x=(heavy?.19+.125*pulse:rock?.075+.083*Math.sin(beat-.4):.045*swing)*strength
    y=(heavy?.13:rock?.22:.29)*swing*strength
    z=(heavy?.065:rock?.13:.18)*sway*strength
    x*=blend;y*=blend;z*=blend
   }else if(name.startsWith('upper_arm')){
    const reach=alien?.16:0
    x=(heavy?-.38-.23*pulse:rock?-.25-.34*swing:-.19-.26*Math.cos(2*t))*strength
    z=side*(reach+(heavy?.14+.16*lift:rock?.27+.42*Math.max(0,sway*side):.18+.41*Math.cos(t*2+side)))
    if(sing)z=side*(reach+(heavy?.34+.16*pulse*side:rock?.46+.38*sway*side:.38+.31*swing*side))
    if(alien){
     x-=.26+.23*side*swing
     if(side<0)z*=.38
    }
   }else{
    x=(heavy?-.48-.23*hit:rock?-.36-.29*pulse:-.22-.26*swing)*(alien?1:.64)
    y=side*(heavy?.16:rock?.24:.36)*sway
    if(alien){
     x-=side<0?.94+.24*swing:.4+.25*pulse
     y+=side*.24
    }
   }
   const q=new Q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
   q.premultiply(inv).multiply(parent).multiply(new Q().fromArray(sampler.evaluate(times[i])))
   out.push(...q.toArray())
  }
  tracks[idx]=new T.QuaternionKeyframeTrack(track.name,times,out)
 }
 if(alien&&sing)for(const side of ['L','R']){
  // Carry the midpoint ring through half the new forearm rotation.
  const arm=tracks.find(t=>t.name==='forearm'+side+'.quaternion')
  const elbow=tracks.findIndex(t=>t.name==='elbow'+side+'.quaternion')
  const rest=scene.getObjectByName('forearm'+side).quaternion
  const values=[]
  for(let i=0;i<arm.values.length;i+=4){
   const half=rest.clone().slerp(new Q().fromArray(arm.values,i),.5)
   values.push(...half.toArray())
  }
  tracks[elbow]=new T.QuaternionKeyframeTrack('elbow'+side+'.quaternion',arm.times,values)
 }
 return new T.AnimationClip(id+'_'+style+(sing?'Sing':'Dance'),duration,tracks)
}

export function prepareStage(scene,actions,mixer,id){
 scene.updateMatrixWorld(true)
 const alien=id==='varek'
 const mic=alien?headset(scene):scene.getObjectByName('StageMic')
 mic.visible=false
 const flow=id==='phoenix'?phoenixDynamics(scene):waistRig(scene,id)
 const wear=wardrobe(scene,id)
 for(const style of ['Rock','Metal','Pop']){
  for(const mode of ['Sing','Groove']){
   const base=actions[alien?'Idle':mode].getClip()
   const clip=performance(scene,base,id,style,mode==='Sing')
   const body=mode==='Groove'&&id!=='phoenix'?danceCurve(scene,clip):clip
   actions[style+mode]=mixer.clipAction(mode==='Groove'?armDance(scene,body,id,style):body)
  }
 }
 if(!alien)for(const mode of ['Groove','Waltz']){
  const clip=actions[mode].getClip()
  const body=id==='veyra'?danceCurve(scene,clip):clip
  actions[mode]=mixer.clipAction(armDance(scene,body,id,mode==='Groove'?'Original':'Waltz'))
 }
 actions.Breakdance=mixer.clipAction(breakdance(scene,id))
 actions.Ribbon=mixer.clipAction(ribbonDance(scene,id))
 return {id,mic,wear,flow}
}
export function stageControls(onChange){
 const outfit=document.getElementById('outfit'),music=document.getElementById('genre')
 let host
 function store(){
  localStorage.setItem('stage-v1-'+host.id,JSON.stringify([outfit.value,music.value]))
 }
 outfit.onchange=()=>{host.wear(+outfit.value);store()}
 music.onchange=()=>{store();update();onChange()}
 function update(){
  const original=music.value==='Original'
  document.querySelector('[data-act="Groove"]').childNodes.forEach(n=>{if(n.nodeType===3)n.textContent=original?'Groove':'Tanzen'})
 }
 return {
  genre:()=>music.value,
  bind(selected){
   host=selected
   const styles=host.id==='varek'||!looks[host.id]?['Rock','Metal','Pop']:['Original','Rock','Metal','Pop']
   outfit.replaceChildren(...['Original',...(looks[host.id]||[])].map((title,i)=>new Option(title,i-1)))
   music.replaceChildren(...styles.map(label=>new Option(label,label)))
   let saved
   try{saved=JSON.parse(localStorage.getItem('stage-v1-'+host.id))}catch{}
   if(['-1','0','1','2'].includes(saved?.[0]))outfit.value=saved[0]
   if(styles.includes(saved?.[1]))music.value=saved[1]
   host.wear(+outfit.value);update()
  }
 }
}
