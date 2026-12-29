import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export function room(){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,16/9,.03,45)
 scene.background=new T.Color(0x040913)
 scene.fog=new T.FogExp2(0x0b162a,.102)
 const batches=new Map()
 const mat=(color,r=.7,m=.03)=>new T.MeshStandardMaterial({color,roughness:r,metalness:m,side:T.DoubleSide})
 const black=mat(0x111623),wood=mat(0x623d30),edge=mat(0xb59062,.32,.54),seat=mat(0x47546a),wool=mat(0x963c41),wall=mat(0x243249),drape=mat(0x192338)
 const place=(g,m,x,y,z,rz=0,rx=0,ry=0)=>{
  g.rotateZ(rz);g.rotateX(rx);g.rotateY(ry);g.translate(x,y,z)
  if(!batches.has(m))batches.set(m,[])
  batches.get(m).push(g.index?g.toNonIndexed():g)
 }
 const box=(m,x,y,z,w,h,d,r=0,rz=0,rx=0,ry=0)=>place(r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),m,x,y,z,rz,rx,ry)
 let seed=119
 function rnd(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
 const boards=[0x302a31,0x362e31,0x30272b,0x29242c].map(c=>mat(c,.49))
 for(let i=-38;i<=38;i++)box(boards[Math.floor(rnd()*4)],i*.22,-.031,0,.219,.06,14)
 box(wall,0,2.4,-3.35,15,5,.12)
 box(black,0,.08,-3.2,15,.16,.12)
 // A rain-streaked apartment window, with distant lights beyond the glass.
 const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=768
 const c=canvas.getContext('2d'),g=c.createLinearGradient(0,0,0,768)
 g.addColorStop(0,'#07101f');g.addColorStop(.59,'#5c88ad');g.addColorStop(1,'#0e1a31')
 c.fillStyle=g;c.fillRect(0,0,1536,768)
 for(let row=0;row<3;row++){
  for(let i=-10;i<1536;){
   const w=30+rnd()*93,h=230+rnd()*225+row*120
   c.fillStyle=['#294362','#1a3050','#0c192c'][row];c.fillRect(i,h,w,768)
   for(let j=i+8;j<i+w-7;j+=12)for(let k=h+12;k<768;k+=20)if(rnd()<.27){
    c.fillStyle=rnd()<.4?'#efba80':'#90c3ef';c.globalAlpha=.17+rnd()*.65;c.fillRect(j,k,5,8);c.globalAlpha=1
   }
   i+=w+2
  }
 }
 c.filter='blur(4px)';c.drawImage(canvas,0,0);c.filter='none'
 for(let i=0;i<2200;i++){
  const x=rnd()*1536,y=rnd()*768
  c.fillStyle='rgba(201,226,250,.15)';c.fillRect(x,y,1,1+Math.pow(rnd(),8)*50)
 }
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
 const sky=new T.MeshBasicMaterial({map:tex,color:0xbad7ff})
 box(sky,.1,2.13,-3.19,7,3.52,.04)
 for(let i=-3;i<=3;i++)box(black,i*1.12+.05,2.13,-3.13,.052,3.57,.08)
 for(const y of [.36,1.52,3.88])box(black,.1,y,-3.08,7.14,.055,.15)
 box(wood,.1,.325,-3,7.28,.086,.36,.016)
 for(const s of [-1,1]){
  const curtain=new T.PlaneGeometry(3.9,4.2,105,14),p=curtain.attributes.position
  for(let j=0;j<p.count;j++)p.setZ(j,.083*Math.sin(p.getX(j)*21+.16*p.getY(j))+.026*Math.cos(p.getX(j)*37))
  curtain.computeVertexNormals();place(curtain,drape,4.72*s,2.1,-2.85)
 }
 // Empty bench, and the chair opposite.
 function furniture(x,z,w,h,chair){
  box(wood,x,h-.091,z,w,.085,.455,.018)
  box(seat,x,h-.029,z,w+.012,.071,.46,.033)
  box(edge,x,h-.068,z+.219,w,.008,.01)
  for(const s of [-1,1])for(const d of [-1,1]){
   const px=x+s*(w/2-.052),pz=z+d*.174
   box(wood,px,h/2-.04,pz,.042,h-.08,.043,.007,-s*.052)
   box(edge,px+s*.01,.028,pz,.044,.055,.045,.006)
  }
  if(chair){
   for(const s of [-1,1])box(wood,x+s*.204,.778,z-.219,.041,.65,.045,.008,0,-.09)
   box(wood,x,1.036,z-.245,.48,.147,.05,.016)
   for(let i=-2;i<=2;i++)box(wood,x+i*.064,.784,z-.22,.017,.41,.023,.006)
   const cloth=new T.PlaneGeometry(.403,.99,46,54),p=cloth.attributes.position
   for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=p.getY(i),a=v/.495
    p.setXYZ(i,u+.034*a,1.136-.46*Math.sqrt(a*a+.003)+.023*Math.cos(u*22)*a*a,.074*Math.tanh(a*13)+.018*Math.sin(66*u+3*a)+.013*Math.sin(41*u-a))
   }
   cloth.computeVertexNormals();place(cloth,wool,x+.04,0,z-.226)
   for(const s of [-1,1]){
    const curve=new T.CatmullRomCurve3([new T.Vector3(s*.14,1.08,-.24),new T.Vector3(s*.23,.99,-.14),new T.Vector3(s*.24,.79,-.08),new T.Vector3(s*.254,.59,.015)])
    place(new T.TubeGeometry(curve,24,.052,14,false),wool,x,0,z)
   }
  }else{
   box(wood,x,.196,z,w-.1,.036,.055,.006)
   box(mat(0x66728c),x-.57,h+.065,z-.029,.36,.138,.31,.06,.105,.06,.09)
  }
 }
 furniture(-1.04,-.52,1.72,.52,false)
 furniture(1.13,-.52,.505,.52,true)
 for(const [m,gs] of batches){
  const merged=mergeGeometries(gs)
  const o=new T.Mesh(merged,m);scene.add(o)
  gs.forEach(g=>g.dispose())
 }
 function patch(x,z,w,h,color,alpha,glow=false){
  const ca=document.createElement('canvas');ca.width=ca.height=128
  const ctx=ca.getContext('2d'),gradient=ctx.createRadialGradient(64,64,0,64,64,64)
  for(const [r,a] of [[0,1],[.48,.65],[1,0]])gradient.addColorStop(r,'rgba(255,255,255,'+a+')')
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128)
  const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color,map:new T.CanvasTexture(ca),transparent:true,opacity:alpha,depthWrite:false,blending:glow?T.AdditiveBlending:T.NormalBlending}))
  o.rotation.x=-Math.PI/2;o.position.set(x,.002,z);scene.add(o);return o
 }
 patch(-1.04,-.52,2.54,.99,0,.91);patch(1.13,-.52,1.02,.92,0,.91)
 const pool=patch(0,0,3.2,2.4,0x85bbff,.17,true),shadow=patch(0,0,1.12,.68,0,.84)
 const feet=[patch(0,0,.25,.42,0,.89),patch(0,0,.25,.42,0,.89)]
 const hemi=new T.HemisphereLight(0xb7d2ff,0xa87564,.62)
 const spot=new T.SpotLight(0xc0dcff,39,9,.39,.94,2)
 const rim=new T.PointLight(0x6bbaff,10,7),side=new T.PointLight(0xffc299,3,5)
 const face=new T.PointLight(0xffe6d9,4,5)
 side.position.set(1.86,1.98,.15)
 scene.add(hemi,spot,spot.target,rim,side,face)
 const dust=new T.BufferGeometry(),pts=[]
 for(let i=0;i<510;i++)pts.push((rnd()-.5)*8,rnd()*4-1,rnd()*3-2.6)
 dust.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 const stars=new T.Points(dust,new T.PointsMaterial({color:0xb9dbff,transparent:true,opacity:.39,size:.006,depthWrite:false}))
 scene.add(stars)
 function light(t,x,z,flare,quiet,foot){
  spot.position.set(x-.68,3.65,z+1.24);spot.target.position.set(x,1,z)
  spot.angle=.34+flare*.32;spot.intensity=34+flare*13
  sky.color.setScalar(.46+.51*flare-.16*quiet)
  rim.position.set(x+.78,2.26,z-1.29);rim.intensity=5+flare*22
  face.position.set(x+.56,1.8,z+1.94);face.intensity=3.7+flare*1.6-quiet*.48
  hemi.intensity=.55+flare*.35-quiet*.31;side.intensity=2.2*(1-quiet)+.4
  pool.position.set(x,.001,z);shadow.position.set(x,.003,z);pool.scale.setScalar(.84+.52*flare)
  feet.forEach((f,i)=>{f.position.set(foot[i].x,.004,foot[i].z+.049);f.material.opacity=.86*Math.max(0,1-foot[i].lift*9)})
  stars.position.y=.2*Math.sin(t*.23);stars.position.x=.25*Math.sin(t*.34)
 }
 return {scene,camera,light}
}
