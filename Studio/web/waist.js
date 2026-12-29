import * as T from 'three'
const Q=T.Quaternion,V=T.Vector3
// Varek's tunic has only one horizontal ring at the belt. Refine the long
// torso triangles in bind space so their silhouettes can bend between rings.
function refine(mesh,pelvis,spine){
 const g=mesh.geometry,attrs=g.attributes,idx=g.index
 if(!idx||Object.keys(g.morphAttributes).length)return
 const data=Object.fromEntries(Object.entries(attrs).map(([k,a])=>[k,Array.from(a.array)]))
 const midpoints=new Map(),tri=[]
 function mid(a,b){
  const key=Math.min(a,b)+':'+Math.max(a,b)
  if(midpoints.has(key))return midpoints.get(key)
  const id=data.position.length/3
  for(const [k,attr] of Object.entries(attrs)){
   const values=data[k],n=attr.itemSize
   for(let j=0;j<n;j++)values.push(k.startsWith('skin')?values[a*n+j]:(values[a*n+j]+values[b*n+j])*.5)
  }
  midpoints.set(key,id)
  return id
 }
 const y=i=>data.position[3*i+1]
 function cut(a,b,c,depth){
  if(!depth||Math.max(y(a),y(b),y(c))-Math.min(y(a),y(b),y(c))<.032){tri.push(a,b,c);return}
  const d=mid(a,b),e=mid(b,c),f=mid(c,a)
  cut(a,d,f,depth-1);cut(d,b,e,depth-1);cut(f,e,c,depth-1);cut(d,e,f,depth-1)
 }
 for(let i=0;i<idx.count;i+=3){
  const face=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)]
  const waist=face.every(v=>[pelvis,spine].includes(attrs.skinIndex.getX(v))&&y(v)>.96&&y(v)<1.52)
  cut(...face,waist?3:0)
 }
 for(const [k,a] of Object.entries(attrs))g.setAttribute(k,new T.BufferAttribute(new a.array.constructor(data[k]),a.itemSize,a.normalized))
 g.setIndex(tri);g.normalizeNormals()
}
export function waistRig(scene,id){
 const pelvis=scene.getObjectByName('pelvis'),spine=scene.getObjectByName('spine')
 const lumbar=new T.Bone(),waist=new T.Bone()
 lumbar.name='LowerBack';waist.name='Waist'
 pelvis.add(lumbar);lumbar.position.y=.045
 lumbar.add(waist);waist.position.y=.065
 scene.updateMatrixWorld(true)
 const skins=new Map(),seen=new Set()
 scene.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return
  const old=mesh.skeleton,p=old.bones.indexOf(pelvis),s=old.bones.indexOf(spine)
  if(p<0||s<0)return
  if(!skins.has(old)){
   const extra=[lumbar,waist]
   skins.set(old,new T.Skeleton([...old.bones,...extra],[...old.boneInverses,...extra.map(b=>b.matrixWorld.clone().invert())]))
  }
  mesh.skeleton=skins.get(old)
  if(seen.has(mesh.geometry))return
  seen.add(mesh.geometry)
  if(id==='varek'&&mesh.material.name==='Indigo')refine(mesh,p,s)
  const {position,skinWeight:w,skinIndex:j}=mesh.geometry.attributes
  const bones=[p,old.bones.length,old.bones.length+1,s]
  for(let i=0;i<position.count;i++){
   const h=position.getY(i)
   if(h<=1.075||h>=1.365)continue
   let mass=0
   for(let k=0;k<4;k++)if([p,s].includes(j.getComponent(i,k)))mass+=w.getComponent(i,k)
   if(mass<.999)continue
   const u=T.MathUtils.clamp((h-1.08)/.275,0,1)*3
   const k=Math.min(2,Math.floor(u)),v=u-k
   j.setXYZW(i,bones[k],bones[k+1],0,0)
   w.setXYZW(i,1-v,v,0,0)
  }
  j.needsUpdate=w.needsUpdate=true
 })
 // Same endpoint as the original spine. Two intermediate transforms carry
 // the belt, abdominal panel and trim continuously around the bend.
 const follow=()=>{
  lumbar.quaternion.identity().slerp(spine.quaternion,.29)
  waist.quaternion.identity().slerp(spine.quaternion,.42)
 }
 follow.reset=()=>{lumbar.quaternion.identity();waist.quaternion.identity()}
 return follow
}

// Move part of the twist into the hips a fraction of a beat before the
// ribcage. Compensate the thigh sockets so planted feet keep their paths.
export function danceCurve(scene,clip){
 const tracks=clip.tracks
 const read=name=>tracks.find(t=>t.name===name)?.createInterpolant()
 const pelvis=read('pelvis.quaternion'),spine=read('spine.quaternion'),chest=read('chest.quaternion')
 if(!pelvis||!spine)return clip
 const legs=['thighL','thighR'].map(name=>({name,q:read(name+'.quaternion'),p:read(name+'.position'),rest:scene.getObjectByName(name).position}))
 const times=[],out=new Map(),at=(s,t)=>new Q().fromArray(s.evaluate(t)).normalize()
 const put=(key,value)=>{if(!out.has(key))out.set(key,[]);out.get(key).push(...value.toArray())}
 for(let i=0;i<=96;i++){
  const t=clip.duration*i/96
  times.push(t)
  // Sample on the loop, so the separation between hips and shoulders
  // stays proportional to the tempo even while scrubbing a song.
  const phase=offset=>at(spine,(t+clip.duration*(1+offset))%clip.duration)
  const now=phase(0).slerp(phase(-.036),.56),lead=phase(.025)
  const hip=new Q().slerp(lead,.26)
  const inv=hip.clone().invert()
  put('pelvis.quaternion',at(pelvis,t).multiply(hip))
  const back=inv.clone().multiply(now)
  if(chest){
   const upper=new Q().slerp(back,.34)
   put('chest.quaternion',upper.clone().multiply(at(chest,t)))
   back.multiply(upper.invert())
  }
  put('spine.quaternion',back)
  for(const {name,p,q,rest} of legs){
   if(!q)continue
   put(name+'.quaternion',inv.clone().multiply(at(q,t)))
   put(name+'.position',(p?new V().fromArray(p.evaluate(t)):rest.clone()).applyQuaternion(inv))
  }
 }
 const result=tracks.filter(t=>!out.has(t.name))
 for(const [key,values] of out){
  const Track=key.endsWith('position')?T.VectorKeyframeTrack:T.QuaternionKeyframeTrack
  result.push(new Track(key,times,values))
 }
 return new T.AnimationClip(clip.name,clip.duration,result)
}
