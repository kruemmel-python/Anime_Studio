import * as T from 'three'
import {ARKIT} from '../rig-import-face.js'

// Facial patches share one analytic skin surface. Dimensions below are mm.
// Each mesh carries only the native expression deltas affecting that region.
const {sin,cos,sqrt,exp,abs,PI}=Math
const sat=x=>Math.max(0,Math.min(1,x))
const bell=(x,y)=>exp(-x*x-y*y)
const sides=['Left','Right']
const bilateral=names=>names.flatMap(n=>sides.map(s=>n+s))
const lips=ARKIT.filter(k=>/^(mouth|tongue|jaw)/.test(k))
const cheeks=['cheekPuff',...bilateral(['cheekSquint','noseSneer'])]
const jaw=['jawLeft','jawRight','jawForward','jawOpen']
function patch(root,name,n,m,keys,sample,roughness=.65,reverse=false){
 const geo=new T.BufferGeometry(),pos=[],rgb=[],index=[]
 const deltas=keys.map(()=>[])
 for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
  const u=2*i/n-1,v=j/m
  const [x,y,z,c]=sample(u,v,'')
  pos.push(x*.001,y*.001,z*.001)
  rgb.push(c.r,c.g,c.b)
  keys.forEach((key,k)=>{
   const [a,b,d]=sample(u,v,key)
   deltas[k].push((a-x)*.001,(b-y)*.001,(d-z)*.001)
  })
  if(i<n&&j<m){
   const a=j*(n+1)+i,b=a+n+1
   if(reverse)index.push(a,b,a+1,b,b+1,a+1)
   else index.push(a,a+1,b,b,a+1,b+1)
  }
 }
 const attr=a=>new T.Float32BufferAttribute(a,3)
 geo.setAttribute('position',attr(pos))
 geo.setAttribute('color',attr(rgb))
 geo.setIndex(index);geo.computeVertexNormals()
 // Grid poles and closed corners can have a zero-area end triangle.
 const normal=geo.attributes.normal,tmp=new T.Vector3()
 for(let i=0;i<normal.count;i++){
  if(tmp.fromBufferAttribute(normal,i).lengthSq()>.99)continue
  const p=i%(n+1)<n/2?i+1:i-1
  tmp.fromBufferAttribute(normal,p)
  if(tmp.lengthSq()<.01)tmp.set(0,0,1)
  normal.setXYZ(i,tmp.x,tmp.y,tmp.z)
 }
 if(keys.length){
  geo.morphTargetsRelative=true
  geo.morphAttributes.position=deltas.map((a,i)=>Object.assign(attr(a),{name:keys[i]}))
 }
 const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness,side:T.DoubleSide}))
 mesh.name=name;root.add(mesh)
}

export function createHead(p={}){
 const group=new T.Group();group.name='CreatorPortrait'
 const anime=p.style!=='studio'
 const color=v=>new T.Color(v)
 const skin=color(p.skin||'#e3aa8a'),lip=color(p.lip||'#ad5159')
 const brow=color(p.hairColor||'#352128').multiplyScalar(.7)
 const iris=color(p.iris||'#26bbad'),ink=color('#181320'),white=color('#fffaf8')
 const nose=(p.nose||1)*(anime?.61:1),eyes=p.eyeSize||1
 const eyeW=(anime?23:19)*eyes,eyeH=(anime?14.1:9.4)*eyes
 function row(y){
  const q=sqrt(Math.max(0,1-((y-5)/130)**2))
  const lower=sat((2-y)/108)
  return [95*q*(1+.24*sat((-y-80)/45)**2+(.5*((p.jaw||1)-1)-(anime?.235:.115))*lower**1.18),-5+42*lower**1.7,102*q]
 }
 function relief(x,y){
  const a=abs(x)
  return nose*(13*bell(x/11,(y+2)/29)+15*bell(x/11,(y+17)/9)+7*bell((a-10)/6,(y+20)/6))
   +5*bell((a-44)/28,(y+18)/23)-4*bell((a-37)/24,(y-13)/15)
   +4*bell(x/31,(y+50)/17)+6*bell(x/32,(y+96)/18)
 }
 function depth(x,y){
  const [w,z,r]=row(y)
  return z+r*sqrt(sat(1-(x/Math.max(.1,w))**2))+relief(x,y)
 }
 function deform(x,y,z,key){
  const s=x>0?'Left':'Right',k=x>0?1:-1
  const jaw=sat((-y-40)/44),cheek=bell((abs(x)-45)/28,(y+24)/22)
  if(key==='jawOpen')return [x,y-23*jaw,z-5*jaw]
  if(key==='jawLeft'||key==='jawRight')return [x+(key==='jawLeft'?8:-8)*jaw,y,z]
  if(key==='jawForward')return [x,y,z+8*jaw]
  if(key==='cheekPuff')return [x+6*k*cheek,y,z+9*cheek]
  if(key==='cheekSquint'+s)return [x,y+5*cheek,z+3*cheek]
  if(key==='noseSneer'+s){
   const lift=bell((abs(x)-11)/9,(y+21)/9)
   return [x+k*lift,y+4*lift,z+lift]
  }
  return [x,y,z]
 }
 patch(group,'Face',80,56,[...jaw,...cheeks],(u,v,key)=>{
  const y=5+130*sin((v-.5)*PI),[w,c,r]=row(y),a=u*PI,f=cos(a),x=w*sin(a)
  const z=c+f*r+(f>0?relief(x,y)*sat(f*3):0)
  if(key)return f>0?deform(x,y,z,key):[x,y,z]
  const blush=bell((abs(x)-47)/21,(y+12)/12)*sat(f)*.24
  return [x,y,z,skin.clone().lerp(lip,blush)]
 })
 for(const [idx,side] of sides.entries()){
  const sign=idx?-1:1,flip=sign<0
  patch(group,'Ear'+side,28,14,[],(u,v)=>{
   const a=PI*u,b=(v-.5)*PI,t=sin(a)*cos(b),h=sin(b)
   const cavity=bell(t*1.9,h*1.65)*sat(cos(a)*4)
   return [sign*(90+13*t+4*h),-5+22*h,1+12*cos(a)*cos(b)-7*cavity,skin.clone().lerp(lip,cavity*.48)]
  },.68,flip)
  patch(group,'Nostril'+side,14,4,['noseSneer'+side],(u,v,key)=>{
   const x=sign*(8+3.45*u)*sqrt(nose),y=-22+.9*u+(2*v-1)*1.6*sqrt(sat(1-u*u))*nose
   return [...deform(x,y,depth(x,y)+.71,key),skin.clone().multiplyScalar(.29)]
  },.8,flip)
  const actions=['eyeBlink','eyeWide','eyeSquint'].map(n=>n+side)
  const gaze=['eyeLookIn','eyeLookOut','eyeLookUp','eyeLookDown'].map(n=>n+side)
  function eye(u,v,key,edge=0){
   const profile=sat(1-u*u)**.69
   const blink=key===actions[0],wide=key===actions[1],squint=key===actions[2]
   const width=blink?0:wide?1.18:squint?.46:1
   const h=(2*v-1)*profile
   const move=profile*(1-(2*v-1)**2)
   const x=sign*(37+eyeW*(u+move*(key===gaze[0]?-.27:key===gaze[1]?.27:0)))
   const y=13+u*1.65-1.6*profile+eyeH*(h*width+move*(key===gaze[2]?.24:key===gaze[3]?-.24:0))+edge
   const z=depth(x,y)+.88+move*3.4*width
   return [x,y,z]
  }
  patch(group,'Eye'+side,56,30,[...actions,...gaze],(u,v,key)=>{
   const xyz=eye(u,v,key)
   if(key)return xyz
   const x=(u+.07)*eyeW/(eyeH*1.03),y=(2*v-1)*sat(1-u*u)**.69-.12
   const d=Math.hypot(x,y)
   const c=white.clone().multiplyScalar(1-.24*Math.pow(v,4))
   if(d<1){
    const fibers=.93+.07*sin(33*Math.atan2(x,y)+2*d)
    c.copy(iris).multiplyScalar((1.32-.97*y)*fibers)
    c.lerp(ink,sat((d-.79)*5))
    c.lerp(ink,sat((.5-d)*9))
    c.lerp(white,sat((.18-Math.hypot(x*sign+.29,y-.31))*24))
    c.lerp(white,.88*sat((.095-Math.hypot(x*sign-.29,y+.43))*32))
   }
   return [...xyz,c]
  },.36,flip)
  for(const upper of [true,false]){
   patch(group,(upper?'Lash':'Lid')+side,36,3,actions,(u,v,key)=>{
    const rim=(upper?(anime?2.45:1.75):.86)*(.8+.34*u)*sat(1-u*u)**.36
    const [x,y,z]=eye(u,upper?1:0,key,rim*(upper?v-.15:v-.9))
    return [x,y,z+.45,upper?ink:skin.clone().multiplyScalar(.5)]
   },.67,flip)
  }
  patch(group,'Brow'+side,26,4,['browInnerUp','browOuterUp'+side,'browDown'+side],(u,v,key)=>{
   const x=sign*(37+22*u),raise=key==='browInnerUp'?5*(1-u):key==='browOuterUp'+side?6*(1+u):key==='browDown'+side?-6:0
   const y=(anime?40:35)+5*(1-u*u)+u*1.2+(v-.5)*5.5*(1-.5*u)*sat(1-u*u)**.3+raise
   return [x,y,depth(x,y)+1.4,brow]
  },.76,flip)
 }
 // All lip, tooth and tongue boundaries follow the same animated aperture.
 const half=(anime?24:27)*Math.sqrt(p.lips||1)
 function mouth(u,key){
  const a=abs(u),side=u>=0?'Left':'Right',k=u>=0?1:-1
  const b=sat(1-u*u),one=key.endsWith(side)?sat(a*3):0
  const part=n=>key===n+side?one:0
  const smile=part('mouthSmile'),frown=part('mouthFrown'),dimple=part('mouthDimple')
  const funnel=+(key==='mouthFunnel'),pucker=+(key==='mouthPucker'),open=+(key==='jawOpen')
  const dx=key==='mouthLeft'?9:key==='mouthRight'?-9:key==='jawLeft'?3:key==='jawRight'?-3:0
  const x=half*u*(1-.32*funnel-.48*pucker)+k*(5*smile+4*dimple+7*part('mouthStretch'))+dx
  const y=-51+3*a*a+9*a*(smile-frown)+2*dimple
  const seal=key==='mouthClose'?1:part('mouthPress')
  const common=.49*(1-seal)+3*funnel+4*(key==='tongueOut')
  const top=y+b*(common+1.6*open+6*part('mouthUpperUp')+4*(key==='mouthShrugUpper'))
  const bottom=y-b*(common+21*open+6*part('mouthLowerDown')-1*(key==='mouthShrugLower'))
  return {x,top,bottom,b,forward:b*(7*funnel+10*pucker),press:seal}
 }
 function point(m,y,key,z,c){
  // Sample the moved skin at the new mouth coordinate. For jaw opening,
  // invert the piecewise-linear vertical displacement before sampling.
  const restY=key==='jawOpen'?y+23*sat((-y-40)/67):y
  const restX=m.x-(key==='jawLeft'?8:key==='jawRight'?-8:0)*sat((-restY-40)/44)
  const onSkin=deform(restX,restY,depth(restX,restY),key)[2]
  return [m.x,y,onSkin+m.forward+z,c]
 }
 patch(group,'Mouth',30,8,lips,(u,v,key)=>{
  const m=mouth(u,key)
  return point(m,m.bottom+(m.top-m.bottom)*v,key,2.1,ink)
 })
 patch(group,'Teeth',28,4,lips,(u,v,key)=>{
  const m=mouth(u*.84,key)
  const h=Math.min(5.4,(m.top-m.bottom)*.33)
  return point(m,m.top-h*(1-v),key,1.8+sat((m.top-m.bottom-1)/2)*.78,white)
 })
 patch(group,'Tongue',24,6,lips,(u,v,key)=>{
  const m=mouth(u*.65,key),out=key==='tongueOut'
  const y=m.bottom+(.29*v*(m.top-m.bottom)-(out?10*(1-v):0))*sqrt(sat(1-u*u))
  return point(m,y,key,2.5+(out?10:0),lip)
 })
 for(const upper of [true,false]){
  patch(group,upper?'UpperLip':'LowerLip',36,7,lips,(u,v,key)=>{
   const m=mouth(u,key),t=upper?v:1-v
   const roll=key===(upper?'mouthRollUpper':'mouthRollLower')
   const h=(upper?5.1-1.4*bell(6*u,0):6.4)*(p.lips||1)*m.b**.68
   const y=(upper?m.top:m.bottom)+(upper?1:-1)*t*h*(roll?.38:1-.28*m.press)
   return point(m,y,key,3.2+sin(t*PI)*2.1-t*2.35,lip.clone().multiplyScalar(upper?.82:1.06).lerp(skin,t**5*.75))
  },.49)
 }
 return group
}

