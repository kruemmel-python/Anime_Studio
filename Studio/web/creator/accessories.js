import * as T from 'three'

const V=T.Vector3,{sin,cos,PI}=Math
// All decoration is built in bone-local millimetres. Batch by finish to keep
// the number of draws independent of pleats, rose petals and gold filigree.
export function addAccessories(model,p){
 const accent=new T.Color(p.accent||'#c63563')
 const shade=accent.clone().multiplyScalar(.47)
 const light=accent.clone().lerp(new T.Color(0xffe6d6),.33)
 const gold=new T.Color(0xffbd53),ink=new T.Color(0x201c2a),green=new T.Color(0x42794c)
 let parent,sets
 function mount(bone,name){
  parent=new T.Group()
  parent.name=name
  parent.scale.setScalar(.001)
  model.getObjectByName(bone).add(parent)
  sets=new Map()
 }
 function put(g,c,pos=[0,0,0],rot=[0,0,0],scale=[1,1,1]){
  const metal=c===gold
  if(!sets.has(metal))sets.set(metal,{v:[],rgb:[],idx:[]})
  const {v,rgb,idx}=sets.get(metal),base=v.length/3
  g.scale(...scale).rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...pos)
  const a=g.attributes.position
  for(let i=0;i<a.count;i++){
   v.push(a.getX(i),a.getY(i),a.getZ(i))
   rgb.push(c.r,c.g,c.b)
  }
  if(g.index)for(const i of g.index.array)idx.push(i+base)
  else for(let i=0;i<a.count;i++)idx.push(i+base)
  g.dispose()
 }
 function finish(){
  for(const [metal,{v,rgb,idx}] of sets){
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(v,3))
   g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
   g.setIndex(idx);g.computeVertexNormals()
   const m=new T.MeshStandardMaterial({vertexColors:true,metalness:metal?.64:.06,roughness:metal?.26:.48,side:T.DoubleSide})
   const o=new T.Mesh(g,m)
   o.name=parent.name+(metal?'_Gilt':'_Enamel')
   o.castShadow=o.receiveShadow=true
   parent.add(o)
  }
 }
 const oval=(c,pos,r,rot)=>put(new T.SphereGeometry(1,16,10),c,pos,rot,r)
 const ring=(c,pos,r,w,rot,scale)=>put(new T.TorusGeometry(r,w,8,36),c,pos,rot,scale)
 function line(c,r,...path){
  const curve=new T.CatmullRomCurve3(path.map(q=>new V(...q)))
  put(new T.TubeGeometry(curve,path.length*4,r,8),c)
 }
 function face(c,points){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3))
  const idx=[]
  for(let i=2;i<points.length;i++)idx.push(0,i-1,i)
  g.setIndex(idx);put(g,c)
 }
 function star(x,y,z,r){
  const outline=[]
  for(let i=0;i<=10;i++){
   const a=i*PI/5,k=(i%2?.46:1)*r
   outline.push([x+k*sin(a),y+k*cos(a),z])
   if(i){
    face(gold,[[x,y,z+r*.32],outline[i-1],outline[i]])
    face(shade,[[x,y,z-r*.24],outline[i],outline[i-1]])
   }
  }
  oval(accent,[x,y,z+r*.32],[r*.24,r*.24,r*.15])
 }
 if(['glasses','cat','headphones','crown'].includes(p.accessory)){
  mount('Head','Adornment')
  if(p.accessory==='glasses'){
   line(gold,1.8,[-9,15,114],[0,19,116],[9,15,114])
   for(const s of [-1,1]){
    ring(ink,[39*s,12,109],31,2.4,[0,.15*s,0],[1,.85,1])
    ring(gold,[39*s,12,109],28.8,.7,[0,.15*s,0],[1,.85,1])
    line(ink,2.1,[69*s,18,104],[83*s,19,91],[98*s,16,18],[98*s,4,-10])
    oval(gold,[72*s,18,105],[3,2.4,2])
   }
  }else if(p.accessory==='cat'){
   for(const s of [-1,1]){
    const a=[s*28,132,34],b=[s*91,82,39],tip=[s*99,190,12],back=[s*70,100,-18]
    face(ink,[a,b,tip]);face(ink,[tip,a,back]);face(ink,[tip,b,back])
    face(light,[[s*46,132,36],[s*86,103,38],[s*93,174,21]])
    line(gold,1.9,a,[s*76,176,22],tip,[s*98,128,31],b)
    star(77*s,114,44,13)
   }
  }else if(p.accessory==='headphones'){
   for(const z of [-8,7]){
    line(ink,6,...Array.from({length:15},(_,i)=>[122*cos(PI*i/14),154*sin(PI*i/14),z]))
   }
   for(const s of [-1,1]){
    oval(ink,[109*s,-3,1],[24,54,46])
    oval(accent,[124*s,-3,1],[20,48,42])
    ring(gold,[138*s,-3,1],29,3,[0,PI/2,0],[1,1.2,1])
    oval(shade,[141*s,-3,1],[7,32,28])
    oval(light,[146*s,-3,1],[4,21,17])
   }
  }else{
   const polar=(a,h,r)=>[r*sin(a),h,r*cos(a)]
   for(let i=0;i<12;i++){
    const a=i*PI/6,t=polar(a,175+(i%2?0:17),95)
    face(gold,[polar(a-PI/12,126,78),polar(a+PI/12,126,78),t])
    oval(accent,t,[5,6,5])
    oval(accent,polar(a,140,84),[5,9,5])
   }
   ring(gold,[0,126,0],78,6,[PI/2,0,0])
   star(0,142,88,17)
  }
  finish()
 }
 if(['scarf','tie','bow'].includes(p.collar)){
  mount('Spine2','Neckwear')
  const depth=y=>{
   const base= y>95?81-(y-95)*.62:y>24?100-(y-24)*.27:111+Math.min(y,0)*.16
   return base+8+(p.bust||0)*67*Math.exp(-((y+41)**2)/5000)
  }
  function sash(s,rows,c){
   let last
   for(const [x,y,w] of rows){
    const row=[-1,0,1].map(k=>[x*s+w*k,y,depth(y)+(k?0:5)])
    if(last)for(let j=0;j<2;j++)face(c,[last[j],last[j+1],row[j+1],row[j]])
    last=row
   }
  }
  if(p.collar==='scarf'){
   for(let j=0;j<3;j++){
    ring(j===1?light:accent,[0,110+16*j,0],73-6*j,18,[PI/2-.16,0,.07*(j-1)])
   }
   sash(-1,[[32,107,21],[49,78,23],[60,38,21],[60,5,21],[52,-35,19],[46,-55,19],[38,-75,18]],accent)
   oval(shade,[-45,104,75],[26,22,17])
   star(-45,104,92,12)
  }else if(p.collar==='tie'){
   sash(1,[[0,103,10],[0,84,11],[0,47,14],[0,14,18],[0,-32,23],[0,-71,25],[0,-100,27],[0,-126,1]],accent)
   oval(shade,[0,112,depth(112)+4],[19,20,11])
   star(0,112,depth(112)+15,11)
   line(gold,2,[-19,18,depth(18)+4],[0,14,depth(14)+7],[19,10,depth(10)+4])
  }else{
   for(const s of [-1,1]){
    sash(s,[[7,105,14],[21,88,16],[32,60,17],[43,34,17],[47,20,17]],shade)
    oval(accent,[s*33,106,94],[37,25,11],[0,s*.14,s*.18])
    oval(light,[s*40,111,103],[23,6,3],[0,s*.14,s*.24])
    oval(shade,[s*33,98,104],[24,4,3],[0,s*.14,-s*.2])
   }
   oval(accent,[0,105,106],[18,20,14])
   star(0,105,120,14)
  }
  finish()
 }
 if(['fan','wand','rose','bag'].includes(p.prop)){
  mount('RightHand','HeldItem')
  parent.position.set(-.037,-.071,.009)
  parent.rotation.set(p.prop==='bag'?.15:.85,0,p.prop==='bag'?-.15:.56)
  if(p.prop==='fan'){
   const point=(i,r)=>[r*sin((i-12)*.086),r*cos((i-12)*.086),i%2?7:-7]
   for(let i=0;i<24;i++){
    const strip=(lo,hi,c)=>face(c,[point(i,lo),point(i,hi),point(i+1,hi),point(i+1,lo)])
    strip(94,267,i%2?accent:shade);strip(267,273,gold);strip(240,244,light)
    if(i%2===0)line(gold,2,[0,0,0],point(i,209))
   }
   line(gold,2,[0,0,0],point(24,273))
   line(ink,8,[0,-58,0],[0,68,0])
   star(0,161,10,39)
  }else if(p.prop==='bag'){
   line(ink,6,[-81,-94,0],[-51,-22,0],[0,0,0],[51,-22,0],[81,-94,0])
   oval(shade,[0,-147,0],[139,102,57])
   oval(accent,[0,-118,20],[136,65,48])
   line(gold,3,[-112,-136,47],[-59,-158,55],[0,-171,57],[59,-158,55],[112,-136,47])
   star(0,-161,60,24)
  }else if(p.prop==='rose'){
   line(green,4,[8,-135,0],[0,0,0],[4,110,0],[-5,235,0])
   for(const s of [-1,1])oval(green,[s*24,126+s*22,0],[14,42,6],[0,0,-s*.82])
   for(let i=0;i<18;i++){
    const a=2.4*i,k=i/18,r=44-42*k
    oval(i%3?accent:light,[-5+r*sin(a),248+23*k,r*cos(a)],[31-12*k,37-15*k,12],[.48-k*.5,a,0])
   }
  }else{
   line(ink,8,[0,-115,0],[0,235,0])
   for(const y of [-111,-89,80,89,199,216])ring(gold,[0,y,0],9,3,[PI/2,0,0])
   oval(accent,[0,-122,0],[14,20,14])
   ring(gold,[0,305,0],82,6)
   ring(accent,[0,305,0],73,3)
   star(0,305,0,79)
   for(const s of [-1,1])for(let i=0;i<3;i++)
    oval(light,[s*(89+i*7),269+i*25,0],[12,39,7],[0,0,-s*.86])
  }
  finish()
 }
 return model
}

