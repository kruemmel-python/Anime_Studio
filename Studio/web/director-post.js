import * as T from 'three'
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js'
import {clamp,finite} from './director-plan.mjs'

// A linear-light pass for lens blur, grade and two-camera dissolves.
// Use the depth texture of the live camera for defocus, not screen radius.
function target(){
 const rt=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:true})
 rt.depthTexture=new T.DepthTexture(1,1)
 return rt
}
const fragmentShader=`
uniform sampler2D image,depthMap,second,secondDepth;
uniform vec3 lens,secondLens;
uniform vec2 pixel;
uniform float time,strength,power,blend,grade,warmth;
varying vec2 v;
float depthAt(float value,vec3 projection){
 return projection.x*projection.y/(projection.y-value*(projection.y-projection.x));
}
vec3 aperture(sampler2D source,sampler2D depthTex,vec3 params,float density){
 float z=depthAt(texture2D(depthTex,v).x,params);
 float coc=clamp(abs(z-params.z)/max(.2,z)*3.2-.22,0.,1.);
 vec3 center=texture2D(source,v).rgb;
 if(coc*density<.027)return center;
 vec3 sum=center;
 float weight=1.;
 vec2 circle=vec2(1.,0.);
 for(int j=0;j<14;j++){
  float r=sqrt((float(j)+.5)/14.);
  circle=mat2(-.73737,.67549,-.67549,-.73737)*circle;
  vec2 uv=clamp(v+circle*pixel*r*coc*density,0.,1.);
  float sampleZ=depthAt(textureLod(depthTex,uv,0.).x,params);
  float mask=1.-smoothstep(.15,.55,(z-sampleZ)/z);
  sum+=textureLod(source,uv,0.).rgb*mask;
  weight+=mask;
 }
 return sum/weight;
}
void main(){
 vec3 img=aperture(image,depthMap,lens,power);
 if(blend>.001){
  vec3 story=aperture(second,secondDepth,secondLens,max(.33,power));
  story*=mix(vec3(.89,.99,1.08),vec3(1.16,1.014,.85),warmth);
  img=mix(img,story,blend);
  img+=vec3(.11,.081,.05)*smoothstep(.0,.48,blend)*(1.-smoothstep(.52,1.,blend));
 }
 float l=dot(img,vec3(.2126,.7152,.0722));
 if(grade==1.){
  img=mix(vec3(l),img,1.08);
  img+=mix(vec3(.0,.012,.02),vec3(.04,.016,.0),smoothstep(.05,.95,l));
 }else if(grade==2.){
  img=mix(img,vec3(l),.16)*vec3(1.04,.98,1.13);
  img+=vec3(.035,.018,.036);
 }else if(grade==3.)img=vec3(max(0.,l*1.12-.016))*vec3(.93,.99,1.07);
 float d=length((v-.5)*vec2(.9,1.04));
 img*=1.-strength*.34*smoothstep(.22,.74,d);
 gl_FragColor=vec4(max(img,vec3(0.)),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 float grain=fract(52.982*fract(dot(vec3(gl_FragCoord.xy,floor(time*24.)),vec3(.06711,.00584,.017))));
 gl_FragColor.rgb+=strength*(grain-.5)/164.;
}`
export function createPost(renderer){
 const main=target(),memory=target(),size=new T.Vector2()
 const values={image:main.texture,depthMap:main.depthTexture,second:memory.texture,secondDepth:memory.depthTexture,
  lens:new T.Vector3(),secondLens:new T.Vector3(),pixel:new T.Vector2(),time:0,strength:0,power:0,blend:0,grade:0,warmth:0}
 const uniforms=Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]))
 const material=new T.ShaderMaterial({uniforms,fragmentShader,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',depthWrite:false,depthTest:false})
 const quad=new FullScreenQuad(material)
 function render(scene,camera,o,focus,story,cue){
  const power=clamp(finite(o.dof))
  const grade=({film:1,dream:2,noir:3})[o.style]||0
  if(!power&&!grade&&!story){renderer.render(scene,camera);return}
  const dest=renderer.getRenderTarget()
  if(dest)size.set(dest.width,dest.height)
  else renderer.getDrawingBufferSize(size)
  const width=Math.max(1,size.x),height=Math.max(1,size.y)
  main.setSize(width,height)
  values.lens.set(camera.near,camera.far,focus)
  values.pixel.set(.009*height/width,.009)
  uniforms.power.value=power
  uniforms.time.value=o.time
  uniforms.grade.value=grade
  uniforms.strength.value=grade?1:story?cue.mix:0
  uniforms.blend.value=story?cue.mix:0
  uniforms.warmth.value=cue?.kind==='memory'||cue?.kind==='reunion'?1:0
  try{
   renderer.setRenderTarget(main)
   renderer.render(scene,camera)
   if(story){
    const cam=story.camera
    values.secondLens.set(cam.near,cam.far,story.focus)
    memory.setSize(width,height)
    renderer.setRenderTarget(memory)
    renderer.render(story.scene,cam)
   }
  }finally{renderer.setRenderTarget(dest)}
  quad.render(renderer)
 }
 return {render,dispose(){quad.dispose();material.dispose();main.dispose();memory.dispose()}}
}
