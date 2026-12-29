import * as T from 'three'
import {clamp,finite} from './director-plan.mjs'

const seedNoise=String.raw`
float hash(vec2 p){
 vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
}
`
const particleVertex=String.raw`
attribute vec4 seed;
uniform float time,wind,intensity;
uniform int effect;
varying vec2 p;
varying float alpha,age,id;
void main(){
 p=position.xy;id=seed.x;
 float u=seed.x*27.;
 float ySpan=4.8;
 float rate=effect==1?1.32:effect==2?.108:effect==3?.069:.34;
 age=fract(seed.y+time*rate*(.68+.72*seed.z));
 vec3 c=vec3((seed.x-.5)*8.,(1.-age)*ySpan,(seed.w-.55)*6.);
 vec2 size=vec2(.0024,.082)*(.64+.55*seed.z);
 float slope=wind*.33;
 if(effect==1)c.x+=age*ySpan*slope;
 if(effect==2||effect==3){
  c.x+=sin(time*1.35+u)*.145+wind*(age-.5)*1.84;
  c.z+=cos(time*1.25+seed.x*10.)*.12;
  if(effect==3)c.y=age*3.86;
  size=vec2((effect==2?.011:.005)*(.55+seed.z));
  slope=0.;
 }
 if(effect==4){
  float side=seed.z>.5?1.:-1.;
  c=vec3(side*(1.63+(seed.x-.5)*.49),.04+age*(1.42+seed.x),-.81+(seed.w-.5)*.48);
  c.x+=age*(sin(2.5*time+u)*.15+.45*wind);
  slope=-.17*wind;size=vec2(.004,.012)*(.25+seed.w)*(1.-age*.64);
 }
 vec4 mv=modelViewMatrix*vec4(c,1.);
 alpha=(1.-smoothstep(intensity-.07,intensity+.01,hash(vec2(seed.w,u))))*
  smoothstep(.3,1.3,-mv.z)*smoothstep(0.,.04,age)*smoothstep(0.,.1,1.-age);
 mv.xy+=vec2(p.x*size.x-p.y*size.y*slope,p.y*size.y);
 gl_Position=projectionMatrix*mv;
}
`
const particleFragment=String.raw`
uniform int effect;
varying vec2 p;
varying float alpha,age,id;
void main(){
 float a=(1.-smoothstep(.02,1.,length(p)))*alpha;
 vec3 tint=vec3(1.);
 if(effect==1){a*=.54;tint=vec3(.59,.8,1.);}
 if(effect==2)tint=vec3(.83,.94,1.);
 if(effect==3){a*=.79;tint=mix(vec3(.41,.69,1.),vec3(1.,.72,.32),id);}
 if(effect==4)tint=vec3(1.,.42*(1.-age),.06);
 gl_FragColor=vec4(tint,a);
 #include <colorspace_fragment>
}
`

// A single instanced draw for independently timed depth-tested particles.
function field(uniforms){
 let n=317
 const random=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}
 const g=new T.InstancedBufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
 g.setIndex([0,1,2,0,2,3])
 g.setAttribute('seed',new T.InstancedBufferAttribute(Float32Array.from({length:10400},random),4))
 const m=new T.ShaderMaterial({uniforms,vertexShader:seedNoise+particleVertex,fragmentShader:particleFragment,transparent:true,depthWrite:false})
 const points=new T.Mesh(g,m)
 points.frustumCulled=false;points.renderOrder=8
 return points
}

const sheetVertex=String.raw`
varying vec2 v;
void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`
const fogFragment=String.raw`
uniform float time,wind,intensity,layer;
varying vec2 v;
void main(){
 vec2 uv=vec2(v.x*8.+layer+time*(.05+.19*wind),v.y*3.);
 float body=noise(uv)*.6+.3*noise(uv*2.7+time*.07)+.1*noise(uv*7.);
 float skin=1.-smoothstep(.08,.99,v.y);
 float a=skin*smoothstep(.15,.83,body)*.41*intensity;
 gl_FragColor=vec4(mix(vec3(.17,.24,.31),vec3(.78,.89,1.),body),a);
 #include <colorspace_fragment>
}
`
const flameFragment=String.raw`
uniform float time,wind,intensity,layer;
varying vec2 v;
void main(){
 float y=v.y,t=time+layer;
 vec2 p=vec2((v.x-.5)*2.-wind*.41*y,y);
 float w=noise(vec2(p.x*4.+t*.75,p.y*3.-t*2.4));
 float h=noise(vec2(p.x*13.-t,p.y*7.-t*4.3));
 float tongues=.22*noise(vec2(p.x*18.,t*2.1));
 float flame=1.-abs(p.x+.27*(w-.5)+.17*y*sin(10.*y+t*3.))-.97*y;
 flame-=.48*w+.22*h-tongues+.21;
 float edge=smoothstep(-.26,.06,flame)*(1.-smoothstep(.83,1.,y));
 float light=smoothstep(.0,.48,flame);
 vec3 c=mix(vec3(.98,.052,.009),vec3(1.,.56,.04),sqrt(light));
 c=mix(c,vec3(1.,.98,.65),light*light);
 gl_FragColor=vec4(c,edge*intensity*smoothstep(.0,.032,y));
 #include <colorspace_fragment>
}
`

function sheet(uniforms,layer,fire){
 const mesh=new T.Mesh(new T.PlaneGeometry(fire?.75:12,fire?1.45:1.55),new T.ShaderMaterial({
  uniforms:{...uniforms,layer:{value:layer}},vertexShader:sheetVertex,fragmentShader:seedNoise+(fire?flameFragment:fogFragment),
  transparent:true,depthWrite:false,side:T.DoubleSide,blending:fire?T.AdditiveBlending:T.NormalBlending
 }))
 mesh.material.forceSinglePass=true
 return mesh
}

// Select flexible regions using existing cloth masks, material names or
// bone weights. Imported one-piece avatars retain their rigid face and hands.
function flexWeights(mesh){
 const g=mesh.geometry
 if(!g?.attributes.position||g.attributes.directorFlex)return
 const {position,skinWeight,skinIndex,clothMask,hairRegion}=g.attributes
 const values=new Float32Array(position.count)
 const names=[mesh.name,...(Array.isArray(mesh.material)?mesh.material:[mesh.material]).map(m=>m?.name)].join(' ')
 const named=/hair|fringe|locks|ponytail|braid|skirt|veil|scarf|cape|mantel|haar|schal|kleid|dress|ribbon|cloth|wings/i.test(names)
 const fitted=/\b(top|bottom|jacket|shirt|trousers|blouse|pants|suit|coat|indigo|velvet)\b/i.test(names)
 if(!g.boundingBox)g.computeBoundingBox()
 const box=g.boundingBox,size=box.getSize(new T.Vector3())
 const span=Math.max(.001,size.y)
 const weights=mesh.skeleton?.bones.map(b=>/hair|fringe|locks|ends|braid|stream|cape|ribbon|train|skirt|veil|cloth|scarf|tie|flow|pony/i.test(b.name))||[]
 for(let i=0;i<values.length;i++){
  const h=clamp((box.max.y-position.getY(i))/span)
  let amount=clothMask?.getX(i)??0
  if(hairRegion?.getX(i))amount=Math.max(amount,.53*clamp(h*7))
  if(named)amount=Math.max(amount,T.MathUtils.smoothstep(h,.035,.83))
  if(skinWeight&&skinIndex){
   let soft=0
   for(let j=0;j<4;j++)if(weights[skinIndex.getComponent(i,j)])soft+=skinWeight.getComponent(i,j)
   amount=Math.max(amount,soft*clamp(h*7))
  }
  // Fitted garments can ripple outwards but should not blow through the body.
  values[i]=fitted&&amount===0?-T.MathUtils.smoothstep(h,.16,.96):clamp(amount)
 }
 g.setAttribute('directorFlex',new T.BufferAttribute(values,1))
}

function bindWeather(material,state){
 const old=material.onBeforeCompile,key=material.customProgramCacheKey,base=key.call(material)
 material.customProgramCacheKey=()=>base+'|kryth-weather-v2'
 material.onBeforeCompile=function(shader,renderer){
  old.call(this,shader,renderer)
  shader.uniforms.dirWeather=state
  shader.vertexShader='attribute float directorFlex; uniform vec4 dirWeather; varying vec3 dirSkin;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   dirSkin=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
   float angle=dirWeather.x*3.1+dirSkin.y*7.+dirSkin.z*11.;
   float gust=dirWeather.y*max(0.,directorFlex)*(.54+.31*sin(angle)+.15*sin(angle*2.3+dirSkin.x*5.));
   vec3 drift=vec3(.058*gust,.012*abs(gust),-.033*gust);
   #ifdef STANDARD
    drift+=normalize(mat3(modelMatrix)*objectNormal)*max(0.,-directorFlex)*abs(dirWeather.y)*.005*(1.+sin(angle*2.7));
   #endif
   transformed+=mat3(inverse(modelMatrix))*drift;
   #include <project_vertex>
  `)
  shader.fragmentShader='uniform vec4 dirWeather; varying vec3 dirSkin;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(dirWeather.z>.001){
     vec2 cell=(dirSkin.xy+vec2(dirSkin.z*.61,dirSkin.z*.39))*41.;
     float speed=fract(sin(floor(cell.x)*1.71)*527.34);
     cell.y+=dirWeather.x*(.52+speed*2.1);
     float n=fract(sin(dot(floor(cell),vec2(71.37,9.23)))*15739.);
     vec2 d=(fract(cell)-.5)*vec2(1.,.72);
     float drop=step(.49,n)*(1.-smoothstep(.06,.17,length(d)));
     float glint=drop*(1.-smoothstep(.0,.074,length(d-vec2(-.04,.03))));
     outgoingLight=mix(outgoingLight,outgoingLight*(.86+.25*drop)+vec3(.6,.81,1.)*glint,dirWeather.z);
    }
    #ifdef STANDARD
     if(dirWeather.w>.001){
      float top=smoothstep(.35,.88,(vec4(normal,0.)*viewMatrix).y);
      float fleck=fract(sin(dot(floor(dirSkin*140.),vec3(19.72,4.23,31.7)))*773.);
      outgoingLight=mix(outgoingLight,vec3(.75,.85,1.),dirWeather.w*top*step(.58,fleck)*.54);
     }
    #endif
    #include <opaque_fragment>
  `)
 }
 material.needsUpdate=true
 return ()=>{material.onBeforeCompile=old;material.customProgramCacheKey=key;material.needsUpdate=true}
}
export function createWeather(){
 const group=new T.Group()
 group.name='Regie · Atmosphäre'
 const uniforms={time:{value:0},intensity:{value:0},wind:{value:0},effect:{value:0}}
 const points=field(uniforms);group.add(points)
 const mist=[-2,-.7,.45].map((z,i)=>{
  const m=sheet(uniforms,7*i,false)
  m.position.set(0,.775,z);group.add(m);return m
 })
 const fires=[]
 for(const s of [-1,1]){
  const lamp=new T.PointLight(0xff6724,0,3.8,2)
  lamp.position.set(s*1.63,.65,-.81);group.add(lamp)
  for(const z of [-1,1]){
   const m=sheet(uniforms,s*8+z,true)
   m.position.set(s*1.63,.718,-.81+z*.073);m.rotation.y=z*.5
   group.add(m);fires.push(m)
  }
  fires.push(lamp)
 }
 const state={value:new T.Vector4()},installed=new Map(),actors=new Set()
 function clear(){
  state.value.set(0,0,0,0)
  for(const undo of installed.values())undo()
  installed.clear();actors.clear()
 }
 function update(o){
  const time=o.time,intensity=clamp(finite(o.intensity,.64)),kind=o.weather
  const effect=({rain:1,snow:2,dust:3,fire:4})[kind]||0
  const amount=key=>kind===key?intensity:o.oldWeather===key?o.oldAmount:0
  const wind=clamp(finite(o.wind),-1,1)+amount('wind')+.36*amount('rain')
  uniforms.time.value=time
  uniforms.effect.value=effect
  uniforms.intensity.value=intensity
  uniforms.wind.value=clamp(wind,-1,1)
  group.visible=!!(effect||kind==='fog')
  points.visible=effect!==0
  points.geometry.instanceCount=[0,1960,2570,740,490][effect]
  for(const m of mist)m.visible=kind==='fog'
  for(const m of fires){
   m.visible=kind==='fire'
   if(m.isLight)m.intensity=intensity*(3+.6*Math.sin(time*8+m.position.x)+.33*Math.sin(time*18))
  }
  const wet=amount('rain'),snow=amount('snow')
  const subjects=[o.actor,o.partner].filter(Boolean)
  if(Array.from(actors).some(a=>!subjects.includes(a)))clear()
  state.value.set(time,uniforms.wind.value,wet,snow)
  if(wind||wet||snow)for(const actor of subjects){
   if(actors.has(actor))continue
   actors.add(actor)
   actor.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.geometry?.attributes.position)return
    flexWeights(mesh)
    for(const m of (Array.isArray(mesh.material)?mesh.material:[mesh.material])){
     if(!m?.isMaterial||m.isShaderMaterial||installed.has(m)||/^(Mund|Zunge|Zahn|Oral|Atemkanal|Sprechsaum|Facettenretina|Teeth|Tongue|Eye)$/i.test(m.name))continue
     installed.set(m,bindWeather(m,state))
    }
   })
  }
 }
 function dispose(){
  clear();group.removeFromParent()
  group.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
 }
 return {group,update,clear,dispose}
}
