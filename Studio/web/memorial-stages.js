import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {surface} from './set-light.js'
export const stages={crypt:['Mondgruft','Untoter · Krypta im Mondlicht'],ofrenda:['Día de Muertos','Voodoo-Puppe · Fest der Erinnerung']}
export function preferredStage(id){
 return {'pixellabs-undead-3417':'crypt','pixellabs-voodoo-doll-3706':'ofrenda'}[id]
}
export async function buildStage(key,style){
 const scene=new T.Group(),fest=key==='ofrenda',pi=Math.PI
 const wall=await new T.TextureLoader().loadAsync('./studios/'+key+'.png')
 wall.colorSpace=T.SRGBColorSpace
 wall.wrapS=wall.wrapT=T.MirroredRepeatWrapping
 wall.repeat.set(4,3);wall.offset.set(-1.5,-1)
 const tint={science_fiction:0xb4e3ff,historical:0xffdcae,fantasy:0xffe6ff,contemporary:0xffffff,neutral:0xffffff}[style]
 const backdrop=new T.MeshBasicMaterial({map:wall,color:tint,toneMapped:false})
 backdrop.color.multiplyScalar(fest?.72:.87)
 const back=new T.Mesh(new T.PlaneGeometry(29.6,12.6),backdrop)
 back.position.set(0,1.76,-3.35);scene.add(back)
 const cache=new Map(),batches=new Map()
 const mat=(color,type='stone')=>{
  const id=color+type
  if(!cache.has(id)){
   const m=new T.MeshStandardMaterial({color,metalness:type==='metal'?.62:.04,roughness:type==='metal'?.38:.86})
   surface(m,type)
   const finish=m.onBeforeCompile
   m.onBeforeCompile=shader=>{
    finish(shader)
    shader.vertexShader=shader.vertexShader.replace('modelMatrix*vec4(position','modelMatrix*instanceMatrix*vec4(position')
   }
   m.customProgramCacheKey=()=> 'memorial-'+type
   cache.set(id,m)
  }
  return cache.get(id)
 }
 const bronze=mat(fest?0xffbd53:0x9c7951,'metal'),slab=mat(fest?0x5c2536:0x273342)
 const dark=mat(fest?0x321028:0x121924),wax=mat(0xffcc89),cream=mat(0xffdfa8)
 const candles=[],lamps=[]
 const boxGeo=new RoundedBoxGeometry(1,1,1,2,.044),round=new T.SphereGeometry(1,20,12)
 const cyl=new T.CylinderGeometry(1,1,1,24),gem=new T.OctahedronGeometry(1)
 const ring=new T.TorusGeometry(1,.13,8,36)
 function part(g,m,x,y,z,w,h,d,angle=0){
  let group=batches.get(g)
  if(!group)batches.set(g,group=new Map())
  if(!group.has(m))group.set(m,[])
  const matrix=new T.Matrix4().makeRotationZ(angle).scale(new T.Vector3(w,h,d)).setPosition(x,y,z)
  group.get(m).push(matrix)
 }
 const box=(...a)=>part(boxGeo,...a),orb=(...a)=>part(round,...a)
 box(mat(fest?0x462333:0x192331,'stone'),0,-.071,0,24,.14,18)
 const glow=document.createElement('canvas');glow.width=glow.height=128
 const ctx=glow.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
 for(const [p,a] of [[0,1],[.08,.61],[.22,.25],[.5,.075],[1,0]])g.addColorStop(p,'rgba(255,154,54,'+a+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
 const halo=new T.SpriteMaterial({map:new T.CanvasTexture(glow),depthWrite:false,blending:T.AdditiveBlending,transparent:true})
 function candle(x,y,z,h,r){
  part(cyl,bronze,x,y+.012,z,r*1.35,.024,r*1.35)
  part(cyl,wax,x,y+h/2,z,r,h,r)
  for(let i=0;i<4;i++)orb(wax,x+r*Math.cos(i),y+h-.012,z+r*Math.sin(i),.007,.014+.011*i,.007)
  part(cyl,dark,x,y+h+.008,z,.002,.016,.002)
  const sprite=new T.Sprite(candles.length?halo.clone():halo)
  scene.add(sprite)
  candles.push({x,y:y+h+.008,z,sprite,phase:candles.length*2.39996,side:x<0?0:1})
 }
 function skull(x,y,z){
  const bone=fest?cream:mat(0xa69b7f),ink=mat(0x180f1e)
  orb(bone,x,y+.16,z,.128,.145,.116)
  box(bone,x,y+.064,z+.037,.16,.105,.127)
  for(const s of [-1,1]){
   const u=x+s*.054
   orb(ink,u,y+.146,z+.101,.043,.045,.02)
   if(fest){
    part(ring,mat(0x00c5bf),u,y+.146,z+.119,.037,.039,.028)
    for(let i=0;i<10;i++)orb(mat(0xf21e69),u+.047*Math.cos(i*pi/5),y+.146+.049*Math.sin(i*pi/5),z+.108,.009,.009,.008)
    orb(bronze,u,y+.146,z+.123,.012,.013,.005)
   }
  }
  if(fest)part(gem,mat(0xed2968),x,y+.231,z+.102,.019,.031,.009)
  part(gem,ink,x,y+.098,z+.112,.015,.022,.013)
  box(ink,x,y+.048,z+.104,.126,.032,.01)
  for(let j=-3;j<=3;j++)box(bone,x+j*.018,y+.048,z+.11,.014,.025,.009)
 }
 let seed=381
 function random(){seed=(seed*16807)%2147483647;return seed/2147483647}
 const petal=new T.SphereGeometry(1,7,5)
 function flower(x,y,z,r){
  const gold=mat(random()<.5?0xff8a02:0xffba04)
  for(let i=0;i<23;i++){
   const a=i*2.4,b=r*.68*Math.sqrt(i/23)
   part(petal,i%4?gold:mat(0xee4700),x+b*Math.cos(a),y+b*Math.sin(a),z+r*.5-b*.65,r*.23,r*.43,r*.29,a-pi/2)
  }
 }
 for(const s of [-1,1]){
  const x=s*1.53
  if(fest){
   for(let i=0;i<3;i++){
    const y=.67+.345*i,z=-.93-.42*i
    const fabric=mat([0x822055,0x075462,0x77144b][i])
    box(fabric,x,y/2,z-.24,1.52,y,.5)
    box(bronze,x,y-.025,z,1.54,.034,.033)
    for(let k=-8;k<=8;k++){
     const u=x+k*.085
     part(gem,k%2?bronze:cream,u,y-.147,z+.02,.034,.06,.008)
     part(gem,fabric,u,y-.147,z+.025,.018,.036,.007)
     flower(u,y+.026+.018*Math.sin(k),z-.015,.052+random()*.036)
    }
    skull(x+s*(i%2?.08:-.35),y,z-.21)
    for(let j=0;j<3;j++)candle(x+s*(.35+j*.107),y,z-.25+random()*.08,.14+random()*.23,.035)
    candle(x-s*.615,y,z-.19,.18+.14*i,.046)
   }
   for(const y of [.08,.113,.371,.4])box(bronze,x,y,-.914,1.5,.009,.014)
   for(let j=-10;j<=10;j++){
    const u=x+j*.07
    const l=.16+.063*Math.cos(j*.7)
    part(gem,mat(0xe95936),u,.244,-.921,.029,.094,.018)
    part(gem,bronze,u,.244,-.912,.016,.051,.014)
    part(cyl,mat(0xf19b16),u,.375-l*.5,-.898,.004,l,.004)
    orb(bronze,u,.377-l,-.898,.013,.018,.012)
   }
   for(let j=0;j<6;j++){
    const u=x+s*(.2+.102*j)
    candle(u,0,-.71+.1*(j%2),.08+random()*.24,.039)
    flower(u,.046,-.52+random()*.1,.078)
   }
   for(let k=0;k<195;k++){
    const v=random()*2.2
    part(petal,mat(k%2?0xff8200:0xffb302),s*(.55+random()*.88+v*.17),.009,v-1.6,.017,.007,.031)
   }
  }else{
   // Stepped stone burial chest with inset panels, quatrefoils and a raised lid.
   box(slab,x,.5,-1.62,1.46,.92,1.13)
   for(const [y,w,h] of [[.095,1.61,.17],[.218,1.52,.083],[.93,1.54,.095],[1.028,1.64,.112],[1.117,1.49,.082]]){
    box(slab,x,y,-1.62,w,h,w-.32)
    box(dark,x,y-h/2,-1.62,w+.01,.018,w-.31)
   }
   for(let i=-1;i<=1;i++){
    const u=x+i*.46
    box(dark,u,.56,-1.048,.386,.524,.048)
    part(ring,bronze,u,.56,-1.006,.156,.162,.062)
    for(let j=0;j<4;j++)part(ring,slab,u+.074*Math.cos(j*pi/2),.56+.074*Math.sin(j*pi/2),-.991,.071,.071,.068)
    part(gem,bronze,u,.56,-.976,.046,.078,.031)
   }
   for(let j=0;j<4;j++)candle(x-s*(.23+.085*j),1.158,-1.37-.17*(j%2),[.11,.29,.2,.13][j],.035)
   for(let j=0;j<3;j++)box(j===1?bronze:dark,x,1.016+.026*j,-.958,1.55,.012,.02)
   for(let j=-6;j<=6;j++)part(gem,bronze,x+j*.112,1.104,-1.023,.031,.028,.012)
   for(const side of [-1,1])box(bronze,x+.692*side,1.161,-1.62,.019,.009,1.04)
   for(let i=0;i<6;i++)candle(x+s*(.058+i*.092),1.158,-1.35-.18*(i%2),[.22,.55,.31,.44,.25,.16][i],.037)
   for(let i=0;i<4;i++)candle(x-s*(.58+i*.09),0,-.74+.11*(i%2),.1+random()*.25,.038)
   for(let i=0;i<39;i++){
    const u=s*(1.91-.33*Math.sin(i*.065))
    part(ring,bronze,u,3.8-i*.068,-1.61,i%2?.011:.029,.05,.033)
   }
  }
  const lamp=new T.PointLight(0xff872c,fest?1.1:.82,1.72)
  lamp.position.set(x,1.56,-.88);scene.add(lamp);lamps.push({lamp,power:lamp.intensity})
 }
 for(const [geo,group] of batches)for(const [material,items] of group){
  const mesh=new T.InstancedMesh(geo,material,items.length)
  items.forEach((v,i)=>mesh.setMatrixAt(i,v))
  mesh.receiveShadow=true;mesh.castShadow=geo!==petal
  scene.add(mesh)
 }
 installFlames(scene,candles,lamps)
 return scene
}

// One draw call for every flame in the room. Keep the base fixed on the wick.
function installFlames(scene,candles,lamps){
 const profile=[[0,0],[.008,.055],[.014,.17],[.015,.26],[.013,.39],[.009,.56],[.005,.73],[.002,.88],[0,1]]
 const geo=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),12)
 const state=new T.InstancedBufferAttribute(new Float32Array(candles.length*4),4)
 state.setUsage(T.DynamicDrawUsage)
 geo.setAttribute('flame',state)
 const mat=new T.ShaderMaterial({
  toneMapped:false,side:T.DoubleSide,
  vertexShader:`
   attribute vec4 flame;
   varying float level,heat;
   void main(){
    level=position.y;
    heat=flame.w;
    vec3 p=position;
    p.xz*=.86+.15*heat;
    p.xz+=flame.xy*level*level;
    p.y*=flame.z;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
   }`,
  fragmentShader:`
   varying float level,heat;
   void main(){
    vec3 c=mix(vec3(.33,.14,.08),vec3(1.,.88,.45),smoothstep(.0,.2,level));
    c=mix(c,vec3(1.,.21,.016),smoothstep(.26,1.,level));
    gl_FragColor=vec4(c*heat,1.);
    #include <colorspace_fragment>
   }`
 })
 const flames=new T.InstancedMesh(geo,mat,candles.length)
 flames.name='Kerzenflammen'
 candles.forEach(({x,y,z},i)=>flames.setMatrixAt(i,new T.Matrix4().makeTranslation(x,y,z)))
 scene.add(flames)
 const sin=Math.sin
 scene.updateCandles=t=>{
  const draft=.009*sin(t*3.1)+.004*sin(t*5.7)
  const energy=[0,0]
  candles.forEach(({phase:p,x,y,z,sprite,side},i)=>{
   const a=t*(8.1+1.4*sin(p))+p
   const pulse=.52*sin(a)+.31*sin(a*2.17+p)+.17*sin(a*3.83-p)
   const dx=draft+.012*sin(a*.74)+.005*sin(a*1.83)
   const dz=.008*sin(a*.91+p)
   const h=.085+.023*pulse+.008*sin(p*3)
   state.setXYZW(i,dx,dz,h,1+.21*pulse)
   sprite.position.set(x+dx*.22,y+h*.38,z+dz*.22+.018)
   sprite.scale.setScalar(.44+.075*pulse)
   sprite.material.opacity=.67+.21*pulse
   energy[side]+=pulse
  })
  state.needsUpdate=true
  lamps.forEach(({lamp,power},side)=>{
   lamp.intensity=power*(1+.07*sin(5*t+side*2)+.32*energy[side]/Math.sqrt(candles.length/2))
  })
 }
 scene.updateCandles(0)
}
