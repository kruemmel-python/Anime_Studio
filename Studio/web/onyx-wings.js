import * as T from 'three'

// Paint in the undeformed wing plane. Both sides share a mirrored pattern;
// skinning then carries the veins and spar edges with the membrane.
function membrane(geometry,red,black){
 const W=3072,H=1280,S=1200
 const ink=new Uint8Array(W*H)
 const pos=geometry.attributes.position,uv=geometry.attributes.uv
 const point=i=>[Math.abs(pos.getX(i)),pos.getY(i)]
 for(let i=0;i<pos.count;i++){
  const [x,y]=point(i)
  uv.setXY(i,x*S/W,(y-.8)*S/H)
 }
 uv.needsUpdate=true
 function line(a,b,r0,r1){
  const x=a[0]*S,y=(a[1]-.8)*S,dx=(b[0]-a[0])*S,dy=(b[1]-a[1])*S
  const rr=Math.max(r0,r1)+1,len=dx*dx+dy*dy||1
  const x0=Math.max(0,Math.floor(x+Math.min(0,dx)-rr)),x1=Math.min(W-1,x+Math.max(0,dx)+rr)
  const y0=Math.max(0,Math.floor(y+Math.min(0,dy)-rr)),y1=Math.min(H-1,y+Math.max(0,dy)+rr)
  for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
   const u=i+.5-x,v=j+.5-y,t=Math.min(1,Math.max(0,(u*dx+v*dy)/len))
   const d=Math.sqrt((u-t*dx)**2+(v-t*dy)**2)
   const k=j*W+i
   ink[k]=Math.max(ink[k],Math.min(255,255*(r0+t*(r1-r0)+.5-d)))
  }
 }
 let seed=341
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function branch(start,angle,length,width,depth){
  let a=start
  const steps=Math.max(6,Math.ceil(length*55)),step=length/steps
  let bend=0
  for(let i=0;i<steps;i++){
   const t=i/steps
   bend=.75*bend+(rand()-.5)*.24
   const dir=angle+bend+.045*Math.sin(i*.83)
   const b=[a[0]+step*Math.cos(dir),a[1]+step*Math.sin(dir)]
   line(a,b,width*(1-.82*t),width*(1-.82*(i+1)/steps))
   if(depth>0&&(i===Math.floor(.36*steps)||i===Math.floor(.65*steps))){
    const side=t<.5?1:-1
    branch(b,angle+side*(.35+.32*rand()),length*(.23+.20*rand()),width*.61,depth-1)
   }
   a=b
  }
 }
 // The ridges follow authored vertex rows, from the wing wrist to each tip.
 function rib(ids,base,end,count,span){
  let pts=ids.map(point)
  for(let pass=0;pass<3;pass++){
   const smooth=[pts[0]]
   for(let j=1;j<pts.length;j++){
    const a=pts[j-1],b=pts[j]
    for(const t of [.25,.75])smooth.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])
   }
   pts=[...smooth,pts.at(-1)]
  }
  const lengths=pts.slice(1).map(([x,y],i)=>Math.hypot(x-pts[i][0],y-pts[i][1]))
  const total=lengths.reduce((a,b)=>a+b,0)
  const width=t=>end+(base-end)*(1-t)**1.45
  let used=0
  for(let i=0;i<lengths.length;i++){
   const a=pts[i],b=pts[i+1],d=lengths[i]
   line(a,b,width(used/total),width((used+d)/total))
   for(let j=0;j<count;j++){
    const t=(j+.5)/count,f=(t*total-used)/d
    if(f<0||f>=1)continue
    const theta=Math.atan2(b[1]-a[1],b[0]-a[0])+(j%2?1:-1)*(.46+rand()*.63)
    branch([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f],theta,span*(.48+.65*rand())*(1-.42*t),2.1+rand()*.85,2)
   }
   used+=d
  }
 }
 rib([1,0,3,6,12,17,18,20,21,27,29],42,28,12,.29)
 rib([29,35,38,41,45,49,53,56,57],31,5,21,.39)
 rib([29,26,25,23,24],12,2,7,.19)
 rib([29,32,39,77,78,81],13,2,10,.23)
 rib([29,36,42,47,51,61,65],17,2,14,.32)
 rib([29,37,43,48,59,60,62,64],13,2,15,.25)
 const pixels=new Uint8Array(W*H*4)
 const colors=[red,black].map(color=>color.clone().convertLinearToSRGB().toArray().map(c=>255*c))
 const table=new Uint8Array(256*4)
 for(let i=0;i<256;i++){
  for(let c=0;c<3;c++)table[i*4+c]=Math.round(T.MathUtils.lerp(colors[0][c],colors[1][c],i/255))
  table[i*4+3]=255
 }
 const dst=new Uint32Array(pixels.buffer),src=new Uint32Array(table.buffer)
 for(let i=0;i<ink.length;i++)dst[i]=src[ink[i]]
 const texture=new T.DataTexture(pixels,W,H)
 texture.colorSpace=T.SRGBColorSpace
 texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter
 texture.magFilter=T.LinearFilter;texture.anisotropy=8;texture.needsUpdate=true
 return texture
}

export function dressWings(meshes){
 const material=id=>meshes.find(m=>m.material.name.endsWith('| '+id))?.material
 const black=material('00').color,red=material('01').color
 for(const m of meshes){
  const mat=m.material
  if(!/\| 1[23]$/.test(mat.name))continue
  mat.vertexColors=false
  mat.emissive.set(0);mat.metalness=.08;mat.roughness=.76
  if(mat.name.endsWith('12')){
   // Exported guide ribbons are only fractions of a millimetre wide and
   // extend beyond the membrane. Their visible replacements are painted above.
   mat.color.copy(black)
   m.visible=false
   m.geometry.setDrawRange(0,0)
  }else{
   mat.color.set(0xffffff)
   mat.map=membrane(m.geometry,red,black)
  }
  mat.needsUpdate=true
 }
}
