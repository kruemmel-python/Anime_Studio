import * as T from 'three'
const tau=2*Math.PI
export function arena(skyOnly=false){
 const g=new T.Group()
 g.name='Onyx · Sternenbastion'
 let seed=127
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function mesh(geo,mat){
  const o=new T.Mesh(geo,mat);g.add(o);return o
 }
 const sky=mesh(new T.SphereGeometry(124,48,32),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 v;
  void main(){
   vec3 p=normalize(v);
   float h=clamp(p.y,0.,1.);
   vec3 col=mix(vec3(.016,.017,.065),vec3(.46,.13,.173),exp(-h*7.));
   col+=vec3(.094,.13,.20)*exp(-h*4.);
   float d=distance(p,normalize(vec3(-.32,.29,-1.)));
   col+=vec3(.67,.46,.39)*exp(-d*10.);
   col+=vec3(.87,.75,.68)*(1.-smoothstep(.078,.08,d));
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
  }`
 }))
 if(skyOnly)sky.material.fragmentShader=sky.material.fragmentShader.replace('-.32,.29','-.41,.205').replace('.078,.08','.046,.048')
 sky.renderOrder=-5
 const stars=[]
 for(let i=0;i<2700;i++){
  const t=tau*rnd(),y=rnd(),r=116*Math.sqrt(1-y*y)
  stars.push(Math.sin(t)*r,y*116,Math.cos(t)*r)
 }
 const pts=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(stars,3)),new T.PointsMaterial({color:0xffe6cf,size:.13}))
 g.add(pts)
 for(let k=0;k<3;k++){
  const vertices=[],faces=[],radius=95-k*12
  for(let i=0;i<=320;i++){
   const a=tau*i/320,x=Math.sin(a)*radius,z=Math.cos(a)*radius
   const y=12-3*k+4*Math.sin(7*a+k)+2*Math.cos(a*17-k)+rnd()*3
   vertices.push(x,-5,z,x,y,z)
   const j=i*2
   if(i)faces.push(j-2,j-1,j,j,j-1,j+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(faces)
  mesh(geo,new T.MeshBasicMaterial({color:[0x73506a,0x443650,0x27253e][k],side:T.DoubleSide}))
 }
 if(skyOnly)return g
 const c=document.createElement('canvas');c.width=c.height=1024
 const ctx=c.getContext('2d')
 ctx.fillStyle='#15182a';ctx.fillRect(0,0,1024,1024)
 for(let y=0;y<4;y++)for(let x=0;x<4;x++){
  const a=x*256,b=y*256
  const grad=ctx.createLinearGradient(a,b,a+215,b+250)
  grad.addColorStop(0,['#585b71','#515669','#464d65'][Math.floor(rnd()*3)]);grad.addColorStop(1,'#36374c')
  ctx.fillStyle=grad;ctx.fillRect(a+2,b+2,252,252)
  ctx.strokeStyle='#878499';ctx.lineWidth=1;ctx.strokeRect(a+3,b+3,249,249)
  ctx.strokeStyle='#353448';ctx.strokeRect(a+9,b+9,237,237)
  for(let j=0;j<1100;j++){
   ctx.fillStyle=rnd()>.5?'#b8c2de13':'#100f1e15'
   ctx.fillRect(a+rnd()*256,b+rnd()*256,1+rnd()*5,1+rnd()*2)
  }
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(16,16);tex.anisotropy=8
 const floor=mesh(new T.CircleGeometry(48,192),new T.MeshStandardMaterial({map:tex,metalness:.22,roughness:.55}))
 floor.rotation.x=-Math.PI/2;floor.receiveShadow=true
 const shadow=mesh(new T.PlaneGeometry(1.7,1.22),new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 v;uniform float density;void main(){gl_FragColor=vec4(.012,.008,.025,density*(1.-smoothstep(.0,.5,distance(v,vec2(.5)))));}',
  uniforms:{density:{value:.72}}
 }))
 shadow.rotation.x=-Math.PI/2
 g.follow=pos=>{
  shadow.position.set(pos.x,.023,pos.z)
  shadow.scale.setScalar(1+pos.y*.34)
  shadow.material.uniforms.density.value=.72/(1+pos.y)
 }
 const brass=new T.MeshStandardMaterial({color:0xd9a66c,metalness:.52,roughness:.34})
 const stone=new T.MeshStandardMaterial({color:0x282740,metalness:.15,roughness:.68})
 const trim=new T.MeshStandardMaterial({color:0x54516b,metalness:.32,roughness:.45})
 const red=new T.MeshStandardMaterial({color:0x6d0b26,side:T.DoubleSide})
 const glow=new T.MeshBasicMaterial({color:0xffb76b})
 for(const r of [2.8,3,7.5,15,15.2,24,32,41.8,42,45]){
  const ring=mesh(new T.RingGeometry(r,r+(r===42?.16:.053),256),r===42?glow:brass)
  ring.rotation.x=-Math.PI/2;ring.position.y=.006
 }
 function repeat(geo,mat,n,r,y,offset=0,turn=0){
  const o=new T.InstancedMesh(geo,mat,n),dummy=new T.Object3D()
  for(let j=0;j<n;j++){
   const a=tau*(j+offset)/n
   dummy.position.set(r*Math.sin(a),y,r*Math.cos(a));dummy.rotation.set(0,a,turn)
   dummy.updateMatrix();o.setMatrixAt(j,dummy.matrix)
  }
  g.add(o)
 }
 const box=(x,y,z)=>new T.BoxGeometry(x,y,z)
 repeat(box(.055,.007,39),brass,24,22.5,.004)
 for(const r of [7.5,15,24,32,42])repeat(new T.CylinderGeometry(.28,.28,.01,4),brass,24,r,.012)
 const N=36
 repeat(new T.CylinderGeometry(.61,.88,7,10),stone,N,46,3.5)
 repeat(new T.CylinderGeometry(.45,.56,6.6,10),trim,N,45.55,3.5)
 for(const h of [.3,.74,6.6,7])repeat(box(1.84,.22,1.85),brass,N,46,h)
 repeat(new T.TorusGeometry(4,.47,8,28,Math.PI),stone,N,45.83,7,.5)
 repeat(new T.TorusGeometry(3.69,.062,6,28,Math.PI),brass,N,45.48,7,.5)
 repeat(new T.ConeGeometry(.96,5,8),stone,N,46,9.5)
 repeat(new T.OctahedronGeometry(.47),glow,N,44.9,4.1)
 repeat(box(7.95,1.03,.69),stone,N,45.84,.5,.5)
 repeat(box(8,.13,.8),brass,N,45.84,1.08,.5)
 repeat(box(2.4,6,.12),red,12,45.56,6.5,.5)
 repeat(box(1.25,1.25,.16),brass,12,45.5,6.7,.5,Math.PI/4)
 repeat(box(.94,.94,.18),red,12,45.47,6.7,.5,Math.PI/4)
 repeat(new T.ConeGeometry(2.4,18,8),stone,12,54,10)
 return g
}
