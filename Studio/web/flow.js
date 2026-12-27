import * as T from 'three'

const V=T.Vector3, M=T.Matrix4, Q=T.Quaternion
const clamp=T.MathUtils.clamp
// Use the sculpted mesh itself to locate control points, including narrow curls.
// Paired sections share a constraint graph across the old bone boundaries.
const regions={
 locks:'hair', ends:'hair', ribbon:'sleeve', stream:'sleeve', train:'skirt', veil:'tie'
}
const range={hair:[1.735,1.17],sleeve:[1.43,.49],skirt:[1.10,.14],tie:[1.426,1.19]}
// The imported hair was sculpted swept back. Retain the original bind
// coordinates for skinning, but derive lengths and targets from a hanging pose.
function drape(p){
 const fall=T.MathUtils.smoothstep(1.77-p.y+.58*Math.max(0,Math.abs(p.x)-.20),0,.22)
 const spread=Math.abs(p.x)
 const back=Math.max(0,-p.z-.175)
 const drop=Math.hypot(back,spread*.62)
 const depth=.083+.21*back+.058*T.MathUtils.smoothstep(p.y,1.53,1.70)
 return new V(p.x*(1-.47*fall),p.y-(.45*drop+.075*T.MathUtils.smoothstep(spread,.245,.47))*fall,T.MathUtils.lerp(p.z,-depth,fall))
}
// Grow sections from disconnected tips toward their common roots. Weld
// duplicated UV seam vertices for this search only, never by spatial proximity.
function strandMap(samples,indices,count){
 const links=new Array(count),seams=new Map(),length=new Float32Array(count)
 const labels=new Int32Array(count)
 for(const {p,i,type} of samples){
  if(type!=='hair'||p.y>1.615)continue
  links[i]=[];length[i]=p.y
  const key=p.toArray().join(',')
  const twin=seams.get(key)
  if(twin!==undefined){links[twin].push(i);links[i].push(twin)}
  else seams.set(key,i)
 }
 for(let i=0;i<indices.length;i+=3){
  for(let k=0;k<3;k++){
   const a=indices[i+k],b=indices[i+(k+1)%3]
   if(links[a]&&links[b]){links[a].push(b);links[b].push(a)}
  }
 }
 const queue=[],visited=new Set()
 let groups=0
 for(const {i} of samples){
  if(!links[i]||visited.has(i)||length[i]>1.385)continue
  const section=[i];visited.add(i)
  for(const a of section)for(const b of links[a]){
   if(length[b]>1.385||visited.has(b))continue
   section.push(b);visited.add(b)
  }
  if(section.length<24)continue
  groups++
  for(const a of section){labels[a]=groups;queue.push(a)}
 }
 for(const i of queue)for(const j of links[i]){
  if(labels[j])continue
  labels[j]=labels[i];queue.push(j)
 }
 return {labels,groups}
}
function lattice(body,scene){
 const g=body.geometry,{position,skinWeight,skinIndex}=g.attributes
 const bones=body.skeleton.bones.slice(),inv=body.skeleton.boneInverses.slice()
 const types=bones.map(b=>regions[b.name.slice(0,-1)])
 // The outer flyaway on the right was originally bound to the torso.
 const lock=bones.findIndex(b=>b.name==='locksR')
 const nodes=[],cells=new Map(),sample=[],size=.049
 const cellKey=(a,b,c)=>a+128*b+16384*c
 const controls=new Map(),mask=new Float32Array(position.count)
 const hair=new Float32Array(position.count)
 const outI=new Uint16Array(position.count*4),outW=new Float32Array(outI.length)
 for(let i=0;i<position.count;i++){
  const p=new V().fromBufferAttribute(position,i)
  const fixed=[]
  let total=0,best=0,base
  for(let j=0;j<4;j++){
   const k=skinIndex.getComponent(i,j),w=skinWeight.getComponent(i,j)
   if(!w)continue
   if(p.x<-.238&&p.y>1.46&&p.y<1.755&&p.z<-.088&&['chest','spine','neck'].includes(bones[k].name)){
    total+=w
    if(w>best){base=lock;best=w}
   }else if(!types[k])fixed.push([k,w])
   else{
    total+=w
    if(w>best){base=k;best=w}
   }
  }
  // The head and neck part of the hair shares Phoenix's colour atlas.
  hair[i]=types[base]==='hair'||(p.y>1.61&&p.z<-.102)?1:0
  if(!total){
   for(let j=0;j<4;j++){
    outI[i*4+j]=skinIndex.getComponent(i,j)
    outW[i*4+j]=skinWeight.getComponent(i,j)
   }
   continue
  }
  const type=types[base],side=bones[base].name.slice(-1)
  sample.push({p,i,type,base,side,fixed,total})
 }
 const {labels,groups}=strandMap(sample,g.index.array,position.count)
 for(const entry of sample){
  const {p,i,type,base,side,total}=entry
  const strand=labels[i]
  const group=type==='hair'?type+strand:type+side
  const key=cellKey(Math.round(p.x/size),Math.round(p.y/size),Math.round(p.z/size))
  let cell=cells.get(key)
  if(!cell)cells.set(key,cell=new Map())
  let n=cell.get(group)
  if(!n){
   const joint=new T.Bone()
   joint.name='flow_'+group+'_'+nodes.length
   scene.add(joint)
   n={joint,id:bones.length,idx:nodes.length,base,type,group,strand,count:0,rest:new V(),p:new V(),
    prev:new V(),goal:new V(),last:new V(),near:new Set(),fixed:0}
   cell.set(group,n);nodes.push(n);bones.push(joint)
  }
  n.rest.add(p);n.count++;n.fixed+=1-total
  entry.key=key;entry.n=n
 }
 for(const n of nodes){
  n.rest.divideScalar(n.count)
  n.shape=n.type==='hair'?drape(n.rest):n.rest
  const [start,end]=range[n.type]
  const u=clamp((start-n.rest.y)/(start-end),0,1)
  n.free=T.MathUtils.smoothstep(u,0,n.type==='tie'?.39:.30)*clamp(1-1.6*n.fixed/n.count,0,1)
  n.weight=n.free
  n.loose=n.strand?T.MathUtils.smoothstep(1.59-n.rest.y,0,.24):0
  // Different curl lengths and cross sections give different response times.
  const variation=.5+.5*Math.sin(2.39996*n.strand)
  n.spring=57-n.loose*(47-23*variation)
  n.damping=3.85-n.loose*(1.84-1.42*variation)
  n.radius=.17+n.loose*(.06+.075*variation)
  n.joint.position.copy(n.rest)
  inv.push(new M().makeTranslation(-n.rest.x,-n.rest.y,-n.rest.z))
  if(!controls.has(n.base))controls.set(n.base,{mat:new M(),q:new Q()})
  n.controller=controls.get(n.base)
 }
 const owner=new Int32Array(position.count).fill(-1)
 for(const {p,i,key,n,fixed,total} of sample){
  const close=[]
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
   const other=cells.get(key+cellKey(dx,dy,dz))?.get(n.group)
   if(!other)continue
   const d=p.distanceToSquared(other.rest)
   if(d<.0064||other===n)close.push([other,1/(.00018+d)**1.55])
  }
  close.sort((a,b)=>b[1]-a[1])
  close.length=Math.min(4-fixed.length,close.length)
  const sum=close.reduce((x,a)=>x+a[1],0)
  owner[i]=n.idx
  for(const [point,w] of close)fixed.push([point.id,total*w/sum])
  fixed.forEach(([j,w],k)=>{outI[i*4+k]=j;outW[i*4+k]=w})
  mask[i]=total*T.MathUtils.smoothstep((range[n.type][0]-p.y)/(range[n.type][0]-range[n.type][1]),.035,.25)
 }
 const edges=[]
 function connect(a,b,k){
  if(!a||!b||a===b||a.near.has(b))return
  if(a.group!==b.group){
   if(a.type!=='hair'||b.type!=='hair')return
   // Only the original triangles bridge neighboring roots.
   k*=.82-.55*Math.max(a.loose,b.loose)
  }
  const length=a.shape.distanceTo(b.shape)
  if(length>.145||length<.0001)return
  a.near.add(b);b.near.add(a)
  if(a.weight+b.weight>0)edges.push({a,b,length,k})
 }
 const triangles=g.index.array
 for(let j=0;j<triangles.length;j+=3){
  const a=nodes[owner[triangles[j]]],b=nodes[owner[triangles[j+1]]],c=nodes[owner[triangles[j+2]]]
  connect(a,b,.86);connect(b,c,.86);connect(c,a,.86)
 }
 for(const n of nodes){
  const {x,y,z}=n.rest
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){
   const other=cells.get(cellKey(Math.round(x/size)+a,Math.round(y/size)+b,Math.round(z/size)+c))?.get(n.group)
   if(n.type!=='hair'&&other&&other.rest.distanceToSquared(n.rest)<.0039)connect(n,other,.18)
  }
 }
 // A weak span across adjacent triangles limits folding without locking the cloth.
 const bending=[]
 for(const n of nodes){
  let up=null
  for(const a of n.near)if(a.rest.y>(up?.rest.y??n.rest.y))up=a
  n.up=up
  if(!up)continue
  let down=null
  for(const b of n.near)if(b.rest.y<(down?.rest.y??n.rest.y))down=b
  if(down&&!up.near.has(down))bending.push([up,down])
 }
 for(const [a,b] of bending)connect(a,b,.052)
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(outI,4))
 g.setAttribute('skinWeight',new T.Float32BufferAttribute(outW,4))
 g.setAttribute('hairRegion',new T.BufferAttribute(hair,1))
 g.setAttribute('clothMask',new T.BufferAttribute(mask,1))
 body.bind(new T.Skeleton(bones,inv),body.bindMatrix.clone())
 return {nodes,edges,controls,bones,inv,groups}
}

// Capsule endpoints are sampled on the moving rig, including a bent elbow and wrist.
function contacts(scene){
 const list=[]
 const bone=name=>scene.getObjectByName(name)
 function add(a,b,r,s=r){
  list.push({from:bone(a),to:bone(b),r,s,a:new V(),b:new V(),oldA:new V(),oldB:new V(),
   start:new V(),axis:new V(),len:0,low:new V(),high:new V()})
 }
 add('pelvis','spine',.177,.141);add('spine','chest',.137,.146)
 add('chest','neck',.162,.109);add('neck','head',.084,.093)
 add('head','head',.132)
 add('upper_armL','upper_armR',.084)
 for(const s of ['L','R']){
  add('chest','bust'+s,.129,.117)
  add('upper_arm'+s,'forearm'+s,.077,.055)
  add('forearm'+s,'wrist'+s,.059,.044)
  add('wrist'+s,'middle01'+s,.044,.054)
  add('middle01'+s,'middle03'+s,.046,.026)
  add('thigh'+s,'shin'+s,.137,.077)
  add('shin'+s,'foot'+s,.079,.047)
  add('foot'+s,'toe'+s,.052)
 }
 return list
}
const delta=new V()
function collide(n,list){
 const p=n.p
 if(p.y<.014)p.y=.014
 for(const c of list){
  if(p.x<c.low.x||p.x>c.high.x||p.y<c.low.y||p.y>c.high.y||p.z<c.low.z||p.z>c.high.z)continue
  delta.subVectors(p,c.start)
  const t=clamp(delta.dot(c.axis)*c.len,0,1)
  delta.addScaledVector(c.axis,-t)
  const r=c.r+(c.s-c.r)*t+.014
  const d=delta.lengthSq()
  if(d>=r*r)continue
  if(d<1e-10)delta.set(0,0,-1)
  p.addScaledVector(delta,r/Math.sqrt(Math.max(1e-10,delta.lengthSq()))-1)
 }
}

// Project interpolated skin vertices too, where a triangle lies between controls.
function surfaceGuard(body,list){
 const active=new WeakSet(),data=list.flatMap(()=>[new T.Vector4(),new T.Vector4()])
 const worldToMesh=new M(),v=new V()
 return ()=>{
  worldToMesh.copy(body.matrixWorld).invert()
  list.forEach((c,i)=>{
   v.copy(c.a).applyMatrix4(worldToMesh);data[2*i].set(v.x,v.y,v.z,c.r+.006)
   v.copy(c.b).applyMatrix4(worldToMesh);data[2*i+1].set(v.x,v.y,v.z,c.s+.006)
  })
  const mat=body.material
  if(active.has(mat))return
  active.add(mat)
  const before=mat.onBeforeCompile.bind(mat),cache=mat.customProgramCacheKey()
  mat.customProgramCacheKey=()=>cache+'_cloth'
  mat.onBeforeCompile=(shader,renderer)=>{
   before(shader,renderer)
   shader.uniforms.contactPoints={value:data}
   shader.vertexShader='attribute float clothMask; uniform vec4 contactPoints['+data.length+'];\n'+shader.vertexShader.replace('#include <skinning_vertex>',`
    #include <skinning_vertex>
    if(clothMask>0.001){
     for(int j=0;j<${data.length};j+=2){
      vec4 a=contactPoints[j],b=contactPoints[j+1];
      vec3 line=b.xyz-a.xyz;
      float u=clamp(dot(transformed-a.xyz,line)/max(dot(line,line),0.000001),0.,1.);
      vec3 diff=transformed-mix(a.xyz,b.xyz,u);
      float depth=mix(a.w,b.w,u)-length(diff);
      if(depth>0.)transformed+=diff*(depth*clothMask/max(length(diff),0.00001));
     }
     transformed.y=max(transformed.y,mix(transformed.y,.009,clothMask));
    }`)
  }
  mat.needsUpdate=true
 }
}

function separate(nodes,grid){
 grid.clear()
 for(const n of nodes){
  if(!n.free)continue
  const p=n.p,key=Math.floor(p.x*25)+Math.floor(p.y*25)*512+Math.floor(p.z*25)*262144
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
   let b=grid.get(key+dx+dy*512+dz*262144)
   while(b){
    const d=delta.subVectors(p,b.p).lengthSq()
    const gap=n.type==='hair'&&b.type==='hair'?.023:.035
    if(d<gap*gap&&d>1e-10&&!n.near.has(b)){
     const correction=(gap/Math.sqrt(d)-1)*.7/(n.free+b.free)
     p.addScaledVector(delta,correction*n.free);b.p.addScaledVector(delta,-correction*b.free)
    }
    b=b.next
   }
  }
  n.next=grid.get(key);grid.set(key,n)
 }
}
export function phoenixDynamics(scene){
 const body=scene.getObjectByName('Phoenix')
 const {nodes,edges,controls,bones,inv,groups}=lattice(body,scene)
 const list=contacts(scene),guard=surfaceGuard(body,list),grid=new Map()
 const headIndex=bones.indexOf(scene.getObjectByName('head'))
 const chestIndex=bones.indexOf(scene.getObjectByName('chest'))
 const pelvisIndex=bones.indexOf(scene.getObjectByName('pelvis'))
 const chestSkin=new M(),hipSkin=new M(),back=new V(),chestQ=new Q()
 // Each lock receives the head's acceleration through a different damped response.
 const response=Array.from({length:groups+1},(_,i)=>({
  lag:new V(),speed:new V(),frequency:6.5+3.8*(1+Math.cos(i*2.4)),
  mass:.44+.29*Math.sin(i*2.4),twist:.36*Math.cos(i*3.8)
 }))
 const headOrigin=new V(),lastHead=new V(),headSpeed=new V(),lastSpeed=new V(),impulse=new V(),side=new V()
 const headSkin=new M(),headPoint=new V()
 const worldToLocal=new M(),invRot=new Q(),rot=new Q(),axis=new V(),direction=new V()
 const goal=new V(),speed=new V(),before=new V()
 let first=true,lastStep=1/72
 function update(dt){
  scene.updateWorldMatrix(true,true)
  worldToLocal.copy(scene.matrixWorld).invert()
  scene.getWorldQuaternion(invRot).invert()
  chestSkin.multiplyMatrices(bones[chestIndex].matrixWorld,inv[chestIndex])
  hipSkin.multiplyMatrices(bones[pelvisIndex].matrixWorld,inv[pelvisIndex])
  chestQ.setFromRotationMatrix(chestSkin)
  headSkin.multiplyMatrices(bones[headIndex].matrixWorld,inv[headIndex])
  for(const [index,c] of controls){
   c.mat.multiplyMatrices(bones[index].matrixWorld,inv[index])
   c.q.setFromRotationMatrix(c.mat)
  }
  for(const c of list){
   c.oldA.copy(c.a);c.oldB.copy(c.b)
   c.a.setFromMatrixPosition(c.from.matrixWorld);c.b.setFromMatrixPosition(c.to.matrixWorld)
   if(first){c.oldA.copy(c.a);c.oldB.copy(c.b)}
  }
  const reset=first||dt>.24||list[0].a.distanceToSquared(list[0].oldA)>.36
  // Limit travel between contact samples even on a fast arm swing.
  let sweep=0
  for(const c of list)sweep=Math.max(sweep,c.a.distanceToSquared(c.oldA),c.b.distanceToSquared(c.oldB))
  const steps=reset?24:clamp(Math.max(Math.round(dt*72),Math.ceil(Math.sqrt(sweep)/.052)),1,10)
  const h=reset?1/72:clamp(dt/steps,1/600,1/60),drag=Math.exp(-3.85*h)
  headOrigin.set(0,1.72,-.21).applyMatrix4(headSkin)
  if(reset){lastHead.copy(headOrigin);lastSpeed.setScalar(0)}
  headSpeed.subVectors(headOrigin,lastHead).divideScalar(Math.max(dt,.008)).clampLength(0,3)
  impulse.subVectors(headSpeed,lastSpeed).clampLength(0,1.6)
  lastHead.copy(headOrigin);lastSpeed.copy(headSpeed)
  side.set(1,0,0).applyQuaternion(chestQ)
  for(const r of response){
   if(reset){r.lag.setScalar(0);r.speed.setScalar(0)}
   r.speed.addScaledVector(impulse,-r.mass).addScaledVector(side,impulse.y*r.twist)
   for(let j=0;j<steps;j++){
    r.speed.addScaledVector(r.lag,-h*r.frequency*r.frequency).multiplyScalar(Math.exp(-h*r.frequency*.92))
    r.lag.addScaledVector(r.speed,h).clampLength(0,.115)
   }
  }
  for(const n of nodes){
   n.last.copy(n.goal)
   n.goal.copy(n.rest).applyMatrix4(n.controller.mat)
   if(n.type==='hair'){
    const follow=.56*T.MathUtils.smoothstep(n.rest.y,1.48,1.81)
    const hip=.88*T.MathUtils.smoothstep(1.57-n.shape.y,0,.35)
    n.goal.copy(n.shape).applyMatrix4(chestSkin).lerp(back.copy(n.shape).applyMatrix4(hipSkin),hip)
    n.goal.lerp(headPoint.copy(n.shape).applyMatrix4(headSkin),follow)
    if(n.loose)n.goal.addScaledVector(response[n.strand].lag,n.loose)
   }
   if(reset){n.p.copy(n.goal);n.prev.copy(n.p);n.last.copy(n.goal)}
  }
  for(let sub=1;sub<=steps;sub++){
   const alpha=sub/steps
   for(const c of list){
    c.start.lerpVectors(c.oldA,c.a,alpha);c.axis.lerpVectors(c.oldB,c.b,alpha)
    const margin=Math.max(c.r,c.s)+.016
    c.low.copy(c.start).min(c.axis).addScalar(-margin)
    c.high.copy(c.start).max(c.axis).addScalar(margin)
    c.axis.sub(c.start);c.len=1/Math.max(1e-9,c.axis.lengthSq())
   }
   for(const n of nodes){
    goal.lerpVectors(n.last,n.goal,alpha)
    before.copy(n.p)
    speed.subVectors(n.p,n.prev).multiplyScalar((n.loose?Math.exp(-n.damping*h):drag)*h/lastStep).clampLength(0,4*h)
    n.p.add(speed)
    n.p.y-=9.81*h*h*n.free
    const k=n.type==='hair'?n.spring:n.type==='tie'?24:13
    n.p.lerp(goal,1-n.free*Math.exp(-k*h*h))
    n.prev.copy(before)
   }
   lastStep=h
   if(sub===steps||sub%2===0)separate(nodes,grid)
   for(let iteration=0;iteration<4;iteration++){
    for(const {a,b,length,k} of edges){
     delta.subVectors(a.p,b.p)
     const d=delta.length()
     if(d<1e-8)continue
     const correction=k*(1-length/d)/(a.weight+b.weight)
     a.p.addScaledVector(delta,-correction*a.weight)
     b.p.addScaledVector(delta,correction*b.weight)
    }
    for(const n of nodes){
     if(!n.free)continue
     // Bound stretching on isolated pieces and preserve the original attachment.
     const radius=(n.type==='hair'?n.radius:.42)*n.free
     goal.lerpVectors(n.last,n.goal,alpha)
     delta.subVectors(n.p,goal).clampLength(0,radius)
     n.p.copy(goal).add(delta)
     if(n.free>.18)collide(n,list)
    }
   }
  }
  for(const n of nodes){
   n.joint.position.copy(n.p)
   if(n.loose){
    const lag=response[n.strand].lag
    n.joint.position.addScaledVector(side,lag.dot(side)*n.loose*.62)
    collide({p:n.joint.position},list)
   }
   n.joint.position.applyMatrix4(worldToLocal)
   const basis=n.type==='hair'?chestQ:n.controller.q
   n.joint.quaternion.copy(basis)
   if(n.up){
    axis.subVectors(n.up.rest,n.rest).normalize().applyQuaternion(basis)
    direction.subVectors(n.up.p,n.p).normalize()
    rot.setFromUnitVectors(axis,direction)
    rot.rotateTowards(identity,Math.max(0,rot.angleTo(identity)-.6))
    n.joint.quaternion.premultiply(rot)
   }
   n.joint.quaternion.premultiply(invRot)
  }
  guard()
  first=false
 }
 update.reset=()=>{first=true}
 update.measure=()=>{
  let inside=0,worst=0,floor=Infinity,free=0
  for(const n of nodes){
   if(n.free<.95)continue
   free++;floor=Math.min(floor,n.p.y)
   for(const c of list){
    delta.subVectors(n.p,c.start)
    const t=clamp(delta.dot(c.axis)*c.len,0,1)
    const penetration=c.r+(c.s-c.r)*t-delta.addScaledVector(c.axis,-t).length()
    if(penetration>.001){inside++;worst=Math.max(worst,penetration)}
   }
  }
  return {inside,worst,floor,free}
 }
 update.stats={strands:groups,nodes:nodes.length,edges:edges.length,colliders:list.length}
 return update
}
const identity=new Q()
