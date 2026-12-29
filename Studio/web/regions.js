import * as T from 'three'

// Split existing skin deformations spatially. All offsets are in bind space,
// so clothing, camera pose and neck rotation do not change the facial masks.
export function regionalFace(faces,phoenix){
 const controls=[]
 for(const mesh of faces){
  const g=mesh.geometry,attrs=g.morphAttributes,xyz=g.attributes.position
  const source=k=>attrs.position[mesh.morphTargetDictionary[k]]
  const scale=phoenix?.65:1
  const fall=(v,r)=>Math.exp(-((v/r)**2))
  const add=(name,vector,weight)=>{
   const data=new Float32Array(xyz.count*3)
   let used=false
   for(let i=0;i<xyz.count;i++){
    const x=xyz.getX(i)+(phoenix?.003:0),y=xyz.getY(i)-(phoenix?1.823:1.817),z=xyz.getZ(i)
    const side=Math.tanh(x/(scale*.013))
    const [dx,dy,dz]=vector(i,x,y,z,side)
    if(Math.abs(dx)+Math.abs(dy)+Math.abs(dz)<1e-7)continue
    data.set([dx,dy,dz],3*i);used=true
   }
   if(!used)return
   const target=new T.BufferAttribute(data,3)
   target.name='region_'+name
   const slot=attrs.position.length
   attrs.position.push(target)
   for(const k of ['normal','color'])if(attrs[k]?.length)attrs[k].push(new T.BufferAttribute(new Float32Array(xyz.count*3),3))
   mesh.morphTargetInfluences.push(0)
   controls.push(c=>{mesh.morphTargetInfluences[slot]=weight(c)||0})
  }
  for(const [k,channel] of [['smile','mouthSmile'],['browRaise','browOuterUp'],['nasalFlare','noseSneer'],['cheekLift','cheekSquint'],['I','mouthStretch'],['gazeUD','eyeLookUp'],['gazeLR','eyeLookOut']]){
   const src=source(k)
   if(!src)continue
   add(k,(i,x,y,z,s)=>[src.getX(i)*s,src.getY(i)*s,src.getZ(i)*s],c=>{
    const diff=n=>(c[n+'Left']||0)-(c[n+'Right']||0)
    if(k==='gazeUD')return .32*(diff(channel)-diff('eyeLookDown'))
    if(k==='gazeLR')return .3*((c.eyeLookOutLeft||0)+(c.eyeLookOutRight||0)-(c.eyeLookInLeft||0)-(c.eyeLookInRight||0))
    if(k==='browRaise')return .5*(diff(channel)-diff('browDown'))
    if(k==='smile')return .5*(diff(channel)-diff('mouthFrown'))+.16*diff('mouthDimple')
    return .45*diff(channel)
   })
  }
  const area=(x,y,z)=>fall(x,.073*scale)*fall(y,.028*scale)*T.MathUtils.smoothstep(z,phoenix?.013:.067,phoenix?.04:.104)
  add('lateral',(i,x,y,z)=>[.013*scale*area(x,y,z),0,0],c=>c.mouthLeft-c.mouthRight+.45*(c.jawLeft-c.jawRight))
  add('forward',(i,x,y,z)=>[0,0,.009*scale*area(x,y,z)],c=>c.jawForward+.5*c.mouthPucker)
  for(const sign of [1,-1]){
   const side=sign===1?'Left':'Right'
   for(const up of [1,-1]){
    add('lip'+side+up,(i,x,y,z,s)=>{
     const w=area(x,y,z)*(1+sign*s)*.5*T.MathUtils.smoothstep(up*y,-.002,.004)
     return [0,up*.006*scale*w,0]
    },c=>up===1?c['mouthUpperUp'+side]+.5*c.mouthShrugUpper-.35*c.mouthRollUpper:
     c['mouthLowerDown'+side]-.5*c.mouthShrugLower-.45*c.mouthRollLower-.3*c['mouthPress'+side])
   }
  }
  add('puff',(i,x,y,z,s)=>{
   const w=fall(Math.abs(x)-.071*scale,.032*scale)*fall(y-.034*scale,.035*scale)*T.MathUtils.smoothstep(z,.01,.05)
   return [.007*scale*w*s,0,.008*scale*w]
  },c=>c.cheekPuff)
 }
 const zero=Object.create(null)
 return data=>{for(const update of controls)update(data||zero)}
}
