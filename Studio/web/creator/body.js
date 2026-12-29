import * as T from 'three'

// All dimensions in metres. The same cross sections drive the silhouette,
// garment panels and skin weights, so changing proportions never scales bones.
export function createBody(p){
 const root=new T.Group(),bones=[],ids={},joints={},batches=new Map()
 const V=T.Vector3,lerp=T.MathUtils.lerp,smooth=T.MathUtils.smoothstep
 const shoulder=.177*p.shoulders,hip=.091*p.hips,waist=.119*p.waist,m=p.muscle
 const jacket=p.top==='jacket',tank=p.top==='tank',boot=p.shoes==='boots',short=p.bottom!=='pants'
 root.name='KRYTH_Body'
 function bone(name,parent,x,y,z=0){
  const node=new T.Bone()
  node.name=name
  joints[name]=new V(x,y,z)
  node.position.copy(joints[name])
  if(parent)node.position.sub(joints[parent])
  ;(parent?bones[ids[parent]]:root).add(node)
  ids[name]=bones.length
  bones.push(node)
 }
 bone('Hips',null,0,.94)
 bone('Spine','Hips',0,1.055)
 bone('Spine1','Spine',0,1.195)
 bone('Spine2','Spine1',0,1.345)
 bone('Neck','Spine2',0,1.468)
 bone('Head','Neck',0,1.64)
 const single=name=>[name,name,0]
 function blend(value,keys){
  for(let i=1;i<keys.length;i++){
   const [start,a]=keys[i-1],[end,b]=keys[i]
   if(value<=end)return [a,b,smooth(value,start,end)]
  }
  return single(keys.at(-1)[1])
 }
 const torso=y=>blend(y,[[.984,'Hips'],[1.088,'Spine'],[1.213,'Spine1'],[1.337,'Spine2'],[1.423,'Spine2'],[1.512,'Neck'],[1.59,'Head']])
 function fabric(name,color,roughness=.65,metalness=0){
  const bucket={name,color,roughness,metalness,xyz:[],tri:[],index:[],weight:[]}
  batches.set(name,bucket)
  return bucket
 }
 const skin=fabric('Skin',p.skin),top=fabric('Top',p.topColor,jacket?.42:.72)
 const bottom=fabric('Denim',p.bottomColor),shoe=fabric('Shoe',p.shoeColor,.43)
 const contrast=fabric('Binding',new T.Color(p.topColor).multiplyScalar(.42))
 const leather=fabric('Leather',0x241d24,.46),sole=fabric('Sole',boot?0x17141c:0xe9e5d8)
 const gold=fabric('Brass',0xe8b969,.32,.55)
 // Ring order is proximal to distal. The mirror reverses triangle winding.
 function loft(mat,rows,point,side=1,n=24){
  let start=mat.xyz.length/3
  for(let j=0;j<rows.length;j++){
   for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n
    const [x,y,z,[b,c,w]]=point(rows[j],Math.sin(a),Math.cos(a),a)
    mat.xyz.push(side*x,y,z)
    mat.index.push(ids[b],ids[c],0,0)
    mat.weight.push(1-w,w,0,0)
    if(!j)continue
    const l=start+i,r=start+(i+1)%n
    if(side>0)mat.tri.push(l-n,l,r,r,r-n,l-n)
    else mat.tri.push(l-n,r,l,r,l-n,r-n)
   }
   start+=n
  }
 }
 function trunk([y,rx,rz,z=0],s,c){
  const bust=p.bust*.066*Math.exp(-((y-1.304)**2)/.005)*Math.max(0,c)**2
  return [s*rx,y,c*rz+z+bust*(.78+.38*Math.sin(s*3)**2),torso(y)]
 }
 const chest=.151*(.67+.33*p.shoulders),pelvis=.172*p.hips
 loft(skin,[[1.592,.045,.04],[1.545,.043,.041],[1.49,.045,.043],[1.459,.056,.053],[1.429,.108,.073],[1.37,.11,.07]],trunk)
 const shell=[
  [1.476,.046,.046],[1.458,.071,.061],[1.446,shoulder*.7,.072],[1.427,shoulder*.97,.082],
  [1.402,shoulder*1.065,.091],[1.366,shoulder,.094],[1.34,chest*1.02,.101],[1.318,chest,.107],
  [1.301,chest,.106],[1.28,chest*.98,.102],[1.25,chest*.96,.097],[1.22,chest*.94,.091],
  [1.18,lerp(chest*.94,waist,.55),.086],[1.13,waist,.083],[1.086,waist*1.02,.087],
  [1.047,lerp(waist,pelvis,.32),.094],[1.01,lerp(waist,pelvis,.66),.106],[.978,pelvis*.93,.11]]
 loft(top,shell,trunk,1,48)
 loft(contrast,[[1.474,.045,.044],[1.469,.061,.057],[1.458,.078,.066],[1.452,.082,.068],[1.45,.07,.061]],trunk,1,40)

 // Inlaid piping follows the bust and waist instead of floating above them.
 function seam(mat,rows,angle,width,depth,side=1){
  loft(mat,rows,(r,s,c)=>{
   const a=angle(r[0])+s*width/r[1]
   const [x,y,z,w]=trunk(r,Math.sin(a),Math.cos(a))
   return [x,y,z+depth+c*.002,w]
  },side,10)
 }
 if(jacket){
  seam(leather,shell,()=>0,.011,.002)
  seam(gold,shell,()=>0,.002,.005)
  for(const side of [-1,1]){
   seam(contrast,shell.slice(1,11),y=>.14+smooth(y,1.235,1.43)*.67,.016,.004,side)
   seam(gold,shell.slice(2,10),y=>.28+smooth(y,1.235,1.43)*.67,.0016,.006,side)
  }
 }else{
  for(const side of [-1,1])seam(contrast,shell.slice(3),y=>.94-.36*smooth(y,1.08,1.36),.005,.003,side)
 }
 const fixed=([y,rx,rz,z=0],s,c)=>[s*rx,y,z+c*rz,single('Hips')]
 loft(bottom,[[1.024,pelvis*.82,.097],[.988,pelvis*.965,.113],[.94,pelvis*1.04,.117,-.005],[.898,pelvis*1.02,.113,-.008],[.855,pelvis*.92,.096,-.01],[.828,pelvis*.77,.071,-.01],[.807,.01,.012]],fixed,1,44)
 loft(leather,[[1.033,lerp(waist,pelvis,.54),.102],[1.028,lerp(waist,pelvis,.63),.107],[.99,pelvis,.12],[.988,pelvis*.95,.115]],trunk,1,48)
 loft(gold,[[1.03,.024,.004,.108],[1.027,.026,.007,.109],[.994,.026,.007,.12],[.991,.024,.004,.119]],fixed)
 if(p.bottom==='skirt'){
  const skirt=fabric('Skirt',p.bottomColor)
  loft(skirt,[[.996,pelvis*.99,.118],[.953,pelvis*1.07,.126],[.9,pelvis*1.12,.132],[.83,pelvis*1.17,.142],[.77,pelvis*1.24,.15],[.718,pelvis*1.31,.154],[.712,pelvis*1.28,.15]],
    (r,s,c,a)=>{
     const [x,y,z,w]=fixed(r,s,c),pleat=(1-smooth(y,.7,.95))*.011*Math.cos(a*18)
     return [x+s*pleat,y,z+c*pleat,w]
    },1,108)
 }
 for(const side of [-1,1]){
  const L=side===1?'Left':'Right'
  const upper=L+'UpLeg',lower=L+'Leg',foot=L+'Foot'
  const thigh=Math.min(.09,.084*(.78+.22*m))*p.hips
  bone(upper,'Hips',side*hip,.932)
  bone(lower,upper,side*hip,.515,.018)
  bone(foot,lower,side*hip,.095,-.012)
  bone(L+'ToeBase',foot,side*hip,.042,.137)
  function leg([y,rx,rz,z=0],s,c){
   const weights=blend(y,[[.072,foot],[.132,lower],[.46,lower],[.57,upper],[.884,upper],[.976,'Hips']])
   return [hip+s*rx,y,z+c*rz,weights]
  }
  loft(bottom,[[.95,.048*p.hips,.083],[.904,thigh,.106],[.852,thigh*1.025,.103],[.784,thigh,.096],[.715,thigh*.92,.083,.005],[.693,thigh*.92,.08,.008],[.688,thigh*.86,.077,.008]],leg,side)
  const lowerMat=short?skin:bottom,knee=.052*Math.min(1,p.hips*1.15)
  loft(lowerMat,[[.728,thigh*.84,.077],[.688,thigh*.86,.078,.008],[.60,knee*1.09,.064,.012],[.542,knee,.057,.018],[.515,knee,.056,.018],[.487,knee*.96,.053,.015],[.438,.054*m,.059,.002],[.385,.055*m,.06,-.01],[.315,.047*m,.051,-.015],[.232,.036,.039,-.015],[.16,.031,.034,-.012],[.085,.03,.032,-.01]],leg,side)
  if(boot)loft(shoe,[[.267,.046,.048,-.015],[.263,.049,.051,-.015],[.246,.048,.05,-.015],[.17,.04,.043,-.013],[.122,.041,.045,-.012],[.091,.045,.054]],leg,side)
  const shoeRing=([y,rx,rz,z],s,c)=>[hip+rx*s*(1+c*.12),y,z+rz*c,single(foot)]
  loft(shoe,[[.135,.031,.034,-.011],[.123,.04,.046,-.009],[.092,.047,.061,.001],[.075,.05,.083,.018],[.065,.053,.104,.04],[.053,.054,.126,.055],[.039,.056,.13,.057],[.02,.056,.13,.057]],shoeRing,side,32)
  loft(sole,[[.03,.055,.13,.057],[.028,.058,.133,.057],[.006,.058,.133,.057],[0,.055,.128,.057],[0,0,0,.057]],shoeRing,side,32)
  loft(boot?gold:contrast,[[.116,.041,.05,-.008],[.109,.044,.055,-.008]],shoeRing,side)

  const arm=L+'Arm',fore=L+'ForeArm',hand=L+'Hand'
  const cos=.68,sin=Math.sqrt(1-cos*cos)
  function limb(d,u=0,z=0){return [shoulder+d*cos+u*sin,1.399-d*sin+u*cos,z]}
  function joint(name,parent,d,u=0,z=0){
   const [x,y,t]=limb(d,u,z)
   bone(name,parent,x*side,y,t)
  }
  bone(L+'Shoulder','Spine2',side*.06,1.395)
  joint(arm,L+'Shoulder',0)
  joint(fore,arm,.294)
  joint(hand,fore,.543)
  const armWeights=d=>blend(d,[[-.064,'Spine2'],[.049,arm],[.237,arm],[.347,fore],[.504,fore],[.56,hand]])
  const armRing=([d,r,h],s,c)=>[...limb(d,s*r*m,c*h*m),armWeights(d)]
  const sleeve=[[-.058,.01,.018],[-.045,.044,.042],[-.019,.063,.059],[.016,.071,.066],[.063,.065,.059],[.112,.058,.054],[.151,.054,.052]]
  const elbow=[[.185,.05,.05],[.239,.046,.045],[.276,.041,.04],[.295,.04,.04],[.319,.043,.043],[.358,.046,.044],[.416,.041,.039],[.475,.033,.031],[.524,.027,.027],[.552,.026,.026]]
  if(tank)loft(skin,[...sleeve,...elbow],armRing,side)
  else if(jacket){
   loft(top,[...sleeve,...elbow.map(([d,w,h])=>[d,w+.006,h+.006])],armRing,side)
   loft(contrast,[[.492,.04,.039],[.54,.035,.035],[.544,.029,.03]],armRing,side)
   loft(gold,[[.516,.039,.037],[.523,.038,.037]],armRing,side)
  }else{
   loft(top,sleeve,armRing,side)
   loft(contrast,[[.124,.058,.055],[.154,.056,.054],[.156,.05,.05]],armRing,side)
   loft(skin,[[.12,.05,.05],...elbow],armRing,side)
  }
  const wrist=.543
  loft(skin,[[.522,.026*m,.026*m],[wrist,.026*m,.027*m],[.566,.024,.033],[.591,.023,.042],[.618,.019,.042],[.637,.015,.038],[.644,.007,.029],[.645,0,0]],
    ([d,w,h],s,c)=>[...limb(d,s*w,c*h),single(hand)],side)
  for(const [i,name] of ['Index','Middle','Ring','Pinky','Thumb'].entries()){
   const thumb=i===4,f=hand+name
   const z=[.029,.009,-.011,-.029,.027][i],len=[.075,.083,.077,.061,.058][i]
   const start=thumb?.567:(i===3?.62:.629),radius=[.0096,.0099,.0095,.0085,.013][i]
   function offset(t){
    const curl=thumb?-.024*t:-.018*t*t
    const spread=thumb?.031*Math.sin(t*1.65):z*t*.26
    return [start+t*len,curl,z+spread]
   }
   for(const [j,t] of [0,.45,.75].entries())joint(f+(j+1),j?f+j:hand,...offset(t))
   loft(skin,[[-.12,.84],[0,1.02],[.2,1],[.43,.93],[.65,.82],[.8,.83],[.94,.72],[1,.5],[1.04,0]],
    ([t,r],s,c)=>{
     const [d,u,v]=offset(t)
     const w=blend(t,[[-.12,hand],[.13,f+1],[.34,f+1],[.57,f+2],[.68,f+2],[.86,f+3]])
     return [...limb(d,u+r*s*radius,v+r*c*radius),w]
    },side,12)
  }
 }
 root.updateMatrixWorld(true)
 const skeleton=new T.Skeleton(bones)
 for(const b of batches.values()){
  if(!b.xyz.length)continue
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(b.xyz,3))
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(b.index,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(b.weight,4))
  g.setIndex(b.tri)
  g.computeVertexNormals()
  const material=new T.MeshStandardMaterial({name:b.name,color:b.color,roughness:b.roughness,metalness:b.metalness,side:T.DoubleSide})
  const mesh=new T.SkinnedMesh(g,material)
  mesh.name='KRYTH_'+b.name
  mesh.bind(skeleton,new T.Matrix4())
  mesh.frustumCulled=false
  mesh.castShadow=mesh.receiveShadow=true
  root.add(mesh)
 }
 return root
}

