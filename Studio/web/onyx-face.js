import * as T from 'three'

// The original eyeballs and the whole mouth each share one untextured material.
// Store coordinates in millimetres in the neutral head frame before skinning.
export function finishFace(meshes,get){
 const cavity=new T.Mesh(new T.SphereGeometry(1,28,18),new T.MeshBasicMaterial({color:0x240811}))
 cavity.position.set(-3.35,-4.63,0)
 cavity.scale.set(2.18,1.08,2.7)
 get('head').add(cavity)
 const head=get('head'),gaze=new T.Vector2()
 for(const m of meshes){
  if(m.material.name.endsWith('| 06')){
   // The hair atlas contains opaque UV islands with transparent gutters.
   // The strips are already shaped by the mesh. Keep their edges continuous.
   const hair=m.material
   hair.transparent=false
   hair.alphaTest=0
   hair.customProgramCacheKey=()=> 'onyx-hair'
   hair.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     diffuseColor.rgb=mix(vec3(.008,.001,.001),diffuseColor.rgb,smoothstep(.15,.94,diffuseColor.a));
     diffuseColor.a=1.;
    `)
   }
   continue
  }
  const eye=m.material.name.endsWith('| 05')
  const skin=m.material.name.endsWith('| 03')
  if(!skin&&!eye&&!m.material.name.endsWith('| 08'))continue
  const g=m.geometry,mat=m.material
  const coord=new T.BufferAttribute(new Float32Array(3*g.attributes.position.count),3)
  const p=new T.Vector3()
  for(let i=0;i<coord.count;i++){
   head.worldToLocal(m.getVertexPosition(i,p).applyMatrix4(m.matrixWorld)).multiplyScalar(10)
   const joint=m.skeleton.bones[g.attributes.skinIndex.getX(i)].name
   if(skin)coord.setXYZ(i,-p.z,p.x,-p.y)
   else if(eye)coord.setXYZ(i,-p.z-Math.sign(-p.z)*29.91,p.x-38,-p.y)
   else coord.setXYZ(i,-p.z,p.x,joint==='teeth_upper'?1:joint==='teeth_lower'?-1:0)
  }
  g.setAttribute('faceMM',coord)
  if(skin){
   // The brow colour is attached to the skin triangles and follows their rig.
   mat.customProgramCacheKey=()=> 'onyx-brows'
   mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 faceMM; varying vec3 browPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n browPos=faceMM;')
    shader.fragmentShader='varying vec3 browPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     float u=(abs(browPos.x)-11.)/42.;
     float t=clamp(u,0.,1.);
     float arch=53.3+6.6*sin(2.77*t)-4.5*smoothstep(.64,1.,t);
     float thickness=(2.32-1.36*t)*(1.-smoothstep(.72,1.,t));
     float y=browPos.y-arch;
     float hair=.5+.5*sin(7.*browPos.x+sign(browPos.x)*y*(1.+8.*t)+sin(3.*browPos.x));
     float soft=.6+.45*fwidth(y);
     float alpha=(1.-smoothstep(thickness-soft,thickness+soft,abs(y)))*smoothstep(-.025,.18,u)*(1.-smoothstep(.93,1.,u))*smoothstep(56.,69.,browPos.z);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.010,.001,.002),alpha*(.73+.19*hair));
    `)
   }
   continue
  }
  if(!eye){
   // Compress the broad vertical tongue tip towards the floor of the mouth.
   const inv=m.matrixWorld.clone().invert()
   for(let i=0;i<coord.count;i++){
    if(coord.getZ(i)!==0)continue
    head.worldToLocal(p.fromBufferAttribute(g.attributes.position,i).applyMatrix4(m.matrixWorld))
    p.x=-3.05+(p.x+3.05)*.52
    p.z*=.88
    head.localToWorld(p).applyMatrix4(inv)
    g.attributes.position.setXYZ(i,p.x,p.y,p.z)
   }
   g.computeVertexNormals()
  }
  mat.color.set(0xffffff);mat.emissive.set(0);mat.metalness=0;mat.roughness=eye?.35:.87
  mat.customProgramCacheKey=()=>eye?'onyx-iris':'onyx-mouth'
  mat.onBeforeCompile=shader=>{
   shader.uniforms.gaze={value:gaze}
   shader.vertexShader='attribute vec3 faceMM; varying vec3 atFace;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n atFace=faceMM;')
   shader.fragmentShader='varying vec3 atFace; uniform vec2 gaze;\n'+shader.fragmentShader.replace('#include <color_fragment>',eye?`
    vec2 p=atFace.xy-gaze;
    float r=length(p),a=atan(p.y,p.x);
    float aa=clamp(fwidth(r),.09,1.);
    float ray=.5+.24*sin(49.*a+r)+.18*sin(83.*a-1.6*r)+.08*cos(133.*a);
    vec3 iris=mix(vec3(.11,.022,.005),vec3(.88,.38,.04),ray);
    iris*=1.-.86*smoothstep(4.5,5.75,r);
    iris=mix(vec3(.006,.003,.008),iris,smoothstep(2.35-aa,2.35+aa,r));
    vec3 white=vec3(.50,.45,.43)*(1.-.52*smoothstep(6.,14.,r));
    diffuseColor.rgb=mix(iris,white,smoothstep(5.85-aa,5.85+aa,r));
    diffuseColor.rgb*=1.-.48*smoothstep(.8,5.,p.y);
    diffuseColor.rgb+=vec3(2.)*(1.-smoothstep(.24,.94,length(p-vec2(-1.6,1.55))));
    diffuseColor.rgb+=vec3(.48)*(1.-smoothstep(.05,.46,length(p-vec2(1.7,-1.2))));
   `:`
    float x=abs(atFace.x);
    float enamel=atFace.z>0.?1.-smoothstep(-21.,-16.,atFace.y):smoothstep(-38.,-31.,atFace.y);
    float seam=abs(fract(x/(atFace.z>0.?8.3:6.3)+.001)-.5)*2.;
    enamel*=.82+.18*smoothstep(.035,.12,seam);
    vec3 tooth=mix(vec3(.16,.023,.025),vec3(.44,.38,.32),enamel);
    vec3 tongue=vec3(.19,.012,.023)*(.72+.28*smoothstep(.1,1.5,x));
    if(atFace.z<-.5)tooth*=.47;
    diffuseColor.rgb=mix(tongue,tooth,step(.5,abs(atFace.z)))*(1.-.66*smoothstep(11.,26.,x));
   `)
  }
 }
 const dir=new T.Vector3(),q=new T.Quaternion()
 function slide(name,lift,advance){
  const b=get(name)
  dir.set(lift,-advance,0).applyQuaternion(head.getWorldQuaternion(q)).applyQuaternion(b.parent.getWorldQuaternion(q).invert())
  b.position.addScaledVector(dir,.1)
 }
 const apply=(v,open)=>{
  for(const s of ['L','R']){
   const shut=v('blink.'+s)
   const lift=2.2*v('browRaise')+.8*open-.75*shut
   slide(s+'_brow_mid',lift,0)
   slide(s+'_brow_outer',lift*.66,0)
   if(shut){
    slide(s+'_eye',0,-5*shut*shut)
    for(const part of ['upper','lower'])slide(s+'_eye_lid_'+part+'_mid',0,5*shut*shut)
   }
  }
  gaze.set(2.4*v('gazeLR'),1.8*v('gazeUD'))
  slide('teeth_upper',-.6,-6)
  slide('teeth_lower',-3,-5)
  slide('tongue',8+3*open+4*v('L')+4*v('TD')+2*v('I'),1+3*open+3*v('L')-2*v('KG'))
 }
 apply.dispose=()=>{cavity.geometry.dispose();cavity.material.dispose();cavity.removeFromParent()}
 return apply
}




