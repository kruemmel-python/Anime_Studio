import * as T from 'three'

const V=T.Vector3,{sin,cos,PI}=Math,tau=2*PI
// Millimetres in the head's bind space. Static roots and flexible ends are
// batched separately so KRYTH's hair solver leaves the hairline in place.
export function createHair(p){
 const group=new T.Group()
 group.name='Coiffure'
 const style=p.hair
 if(style==='none')return group
 const pony=style==='pony',long=style==='long',bob=style==='bob'
 const color=new T.Color(p.hairColor||'#4b2929')
 // A seamless band of fine fibres follows each lock in local coordinates.
 const band=new Uint8Array(512*4)
 for(let i=0;i<512;i++){
  const a=tau*i/512,l=214+13*sin(45*a+2*sin(9*a))+15*cos(92*a)+9*sin(173*a)
  band.set([l,l,l,255],i*4)
 }
 const fibers=new T.DataTexture(band,512,1)
 fibers.wrapS=T.RepeatWrapping;fibers.magFilter=T.LinearFilter
 fibers.generateMipmaps=true;fibers.minFilter=T.LinearMipmapLinearFilter;fibers.needsUpdate=true
 const material=new T.MeshStandardMaterial({map:fibers,vertexColors:true,roughness:.52,metalness:0})
 let positions=[],colors=[],indices=[],locks=[],uv=[]
 function vertex(v,k,u=0){
  uv.push(u,.5)
  positions.push(v.x*.001,v.y*.001,v.z*.001)
  const gleam=.009*Math.max(0,k-.7)
  colors.push(color.r*k+gleam,color.g*k+gleam,color.b*k+gleam)
 }
 function flush(name){
  if(!indices.length)return
  const g=new T.BufferGeometry()
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));uv=[]
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices);g.computeVertexNormals()
  const mesh=new T.Mesh(g,material)
  mesh.locks=locks;locks=[]
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true
  group.add(mesh)
  positions=[];colors=[];indices=[]
 }
 function join(start,count){
  for(let i=0;i<count;i++){
   const a=start+i,b=start+(i+1)%count
   indices.push(a,b,a+count,a+count,b,b+count)
  }
 }
 function scalp(a,b){
  return new V(102*sin(b)*sin(a),8+136*cos(b),-6+112*sin(b)*cos(a))
 }
 function edge(a){
  const front=cos(a)
  return 1.53-.53*front+.24*Math.max(0,-front)-.06*cos(3*a)
 }
 const n=64
 for(let j=0;j<=16;j++){
  for(let i=0;i<n;i++){
   const a=-tau*i/n
   const v=scalp(a,edge(a)*Math.max(.0001,j/16))
   vertex(v,.58+.16*(1-j/16))
  }
  if(j)join((j-1)*n,n)
 }
 // Sweep a flattened lock along a spline, varying the section and tint.
 function lock(path,width,depth,normal,tint=1,steps=14,fine=false){
  const startIndex=positions.length/3
  const spline=new T.CatmullRomCurve3(path.map(q=>q.isVector3?q:new V(...q)))
  const out=new V(...normal),sides=10
  let last
  for(let j=0;j<=steps;j++){
   const u=j/steps,pos=spline.getPoint(u),dir=spline.getTangent(u)
   const across=new V().crossVectors(out,dir)
   if(across.lengthSq()<1e-5)across.copy(last||new V(1,0,0))
   across.normalize()
   if(last&&across.dot(last)<0)across.negate()
   last=across
   const face=new V().crossVectors(dir,across).normalize()
   const r=.012+(.6+.42*sin(PI*u))*Math.pow(1-Math.pow(u,4),.68)*T.MathUtils.smoothstep(u,-.02,.19)
   const start=positions.length/3
   for(let i=0;i<sides;i++){
    const a=tau*i/sides
    const v=pos.clone().addScaledVector(across,width*r*cos(a)).addScaledVector(face,depth*r*sin(a))
    const shine=(.77+.22*sin(a)+.21*cos(4*a+.6*u))*(.8+.24*sin(u*PI))
    vertex(v,tint*shine,.49*cos(a)+.012*sin(4*u+startIndex))
   }
   if(j)join(start-sides,sides)
  }
  locks.push({startIndex,steps,sides,fine})
  if(steps>=16&&!fine){
   for(const sign of [-1,1]){
    const strands=path.map((pt,i)=>{
     const v=pt.isVector3?pt.clone():new V(...pt),k=i/(path.length-1)
     return v.addScaledVector(out,depth*(.72+.19*cos(k*8))).addScaledVector(new V(out.z,0,-out.x),sign*width*(.36+k*.44))
    })
    lock(strands,1.35,.85,normal,tint*(sign===1?1.45:.73),steps,true)
   }
  }
 }
 const anime=p.style==='anime'
 const fullness=anime?1.13:1
 // Layer the crown. Each ridge follows the scalp rather than ending on a
 // horizontal seam. The roots share a slightly offset parting.
 for(let i=0;i<24;i++){
  const a=tau*i/24
  if((long||bob)&&cos(a)<.16)continue
  const path=[]
  for(let j=0;j<=5;j++){
   const u=j/5,b=edge(a)*u
   const v=scalp(a+.33*(1-u),b)
   v.x-=12*(1-u)**2
   v.y+=sin(PI*u)*(anime?8:4)
   if(j===5)v.y-=7+6*sin(8*a)
   path.push(v)
  }
  lock(path,18*fullness,7*fullness,[sin(a),.2,cos(a)],1+.13*sin(i*8),12)
 }
 // Side-swept fringe, overlaid with a fine second layer.
 const part=pony?-.02:-.19
 for(const sign of [-1,1]){
  const count=sign>0?7:5
  for(let i=0;i<count;i++){
   const u=i/(count-1),a=part+sign*(.23+1.08*u)
   const tipX=99*sin(a),tipZ=104*cos(a)
   const tipY=pony?66-41*u:53-22*u+9*cos(u*5*PI)-(anime?10:0)
   const path=[
    [-14+sign*7*u,140,21],
    [-13+sign*23*u,133+4*sin(5*u),62],
    [tipX*.65-8,103-u*8,98-27*u*u],
    [tipX,tipY+22,tipZ+9],
    [tipX+sign*(anime?10:4),tipY,tipZ]
   ]
   lock(path,(pony?14:18)*fullness,9,[sin(a),.4,cos(a)],.98+.13*cos(i*3))
  }
  const short=!long&&!bob
  lock([[sign*73,92,50],[sign*90,61,64],[sign*94,18,55],
    [sign*88,short?-20:-53,49],[sign*80,short?-37:-90,short?43:62]],
    13*fullness,8,[sign,.1,.4],1.13)
  if(anime)lock([[sign*65,83,60],[sign*93,40,47],[sign*100,9,38],[sign*109,-40,48]],9,6,[sign,0,.4],1.24)
 }
 if(anime)lock([[-18,133,4],[-28,163,12],[0,181,31],[26,163,42]],5,2,[0,0,1],1.15)
 if(!pony&&!long&&!bob){
  for(let i=0;i<19;i++){
   const a=1.35+i*(tau-2.7)/18
   const path=[scalp(a+.14,.76),scalp(a+.12,1.3),scalp(a,edge(a)-.13),scalp(a-.16,edge(a))]
   path[3].y-=17+9*cos(i*3)
   path[3].multiplyScalar(anime?1.13:1.04)
   lock(path,16,8,[sin(a),0,cos(a)],1+.11*sin(i*5))
  }
 }
 flush('Crown')
 if(long||bob){
  for(let i=0;i<24;i++){
   const a=1.27+(tau-2.54)*i/23,side=sin(a),back=cos(a)
   const phase=sin(i*3.1+1.5),bend=cos(i*4.4),front=Math.abs(side)**6
   const x=side*112,z=back*128-12
   const bottom=bob?-151+14*bend-17*front:-380+35*phase+94*front
   const path=[scalp(a+.4,.02),scalp(a+.28,.42),scalp(a+.13,.83),scalp(a,1.24),[x,4,z]]
   if(bob){
    path.push([x*1.07,-76,z+5*phase],[x*.98,-116,z+6*bend],[x*.85+7*bend,bottom,z*.79])
   }else{
    path.push([x*1.13+8*phase,-90,z-19],[x+17*bend,-171,z-87-75*front],
     [x*1.09+10*phase,bottom*.78,z-100-90*front],
     [x*.88+18*bend,bottom,z-76-86*front])
   }
   lock(path,19*fullness,(bob?12:16)*fullness,[side,0,back],1+.16*phase,long?24:16)
  }
  flush('HairLocks')
 }else if(pony){
  const ring=new T.Mesh(new T.TorusGeometry(.026,.006,8,24),new T.MeshStandardMaterial({color:0xc49143,metalness:.45,roughness:.36}))
  ring.name='Tie';ring.position.set(0,.071,-.114);ring.rotation.x=.4
  group.add(ring)
  for(let i=0;i<14;i++){
   const a=tau*i/14,x=sin(a),z=cos(a),w=sin(3*a)
   lock([[x*20,60+z*13,-83],[x*23,73+z*21,-117],[x*42,79+z*33,-163],
     [x*54,7,-199+z*49],[x*57-15,-108,-216+z*41],
     [x*39+12,-221,-194+z*34],[x*28+31*w,-295+24*w,-236+29*z]],
     20*fullness,13*fullness,[x,.04,z],1+.14*w,24)
  }
  flush('Ponytail')
 }
 return group
}

