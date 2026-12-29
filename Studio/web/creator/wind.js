import * as T from 'three'

// Bend each lock along its length. Root rings and the continuous scalp stay pinned.
export function windSolver(model){
 const sections=[],head=model.getObjectByName('Head')
 const skirt=model.getObjectByName('KRYTH_Skirt')?.geometry.attributes.position
 const rest=skirt?.array.slice(),hips=model.getObjectByName('Hips')
 const legs=['Left','Right'].map(side=>model.getObjectByName(side+'Leg'))
 const knees=legs.map(()=>new T.Vector3())
 const skull=new T.Vector3(),prior=new T.Vector3(),speed=new T.Vector3(),delta=new T.Vector3()
 model.traverse(o=>{
  if(!o.locks?.length)return
  const attr=o.geometry.attributes.position
  sections.push({o,attr,base:attr.array.slice(),long:o.name!=='Crown'})
 })
 let clock=0,ready=false,lean=0,velocity=0
 return (dt,strength=0,t)=>{
  if(!sections.length&&!skirt)return
  head.getWorldPosition(skull)
  const h=Math.min(.05,Math.max(0,dt))
  if(!ready||skull.distanceTo(prior)>.35||Number.isFinite(t)&&(t<clock||Math.abs(t-clock)>.25)){
   prior.copy(skull);speed.setScalar(0);lean=velocity=0;ready=true
  }
  clock=Number.isFinite(t)?t:clock+h
  delta.subVectors(skull,prior).divideScalar(Math.max(.005,h))
  const inertia=T.MathUtils.clamp(speed.x-delta.x,-1,1)
  speed.lerp(delta,1-Math.exp(-h*7));prior.copy(skull)
  velocity+=(inertia*3.4-lean*47-velocity*7)*h
  lean+=velocity*h
  const w=T.MathUtils.clamp(strength,0,1.5)
  if(skirt){
   // Follow each thigh independently. Spread the bend towards the pleated hem.
   legs.forEach((leg,i)=>hips.worldToLocal(leg.getWorldPosition(knees[i])))
   for(let i=0;i<rest.length;i+=3){
    const x=rest[i],y=rest[i+1],z=rest[i+2]
    const k=T.MathUtils.smoothstep(x,-.1,.1),f=T.MathUtils.smoothstep(1-y,0,.29)
    const kneeZ=T.MathUtils.lerp(knees[1].z,knees[0].z,k)-.018
    const angle=Math.atan2(x,z)
    skirt.array[i]=x+f*(.032*w+lean*.65+.004*Math.sin(5*clock+angle))
    skirt.array[i+1]=y+f*(Math.abs(kneeZ)*.13+.006*w*Math.cos(4*clock+3*angle))
    skirt.array[i+2]=z+f*(.56*kneeZ+.005*Math.cos(3*clock+angle))
   }
   skirt.needsUpdate=true
  }
  for(const {o,attr,base,long} of sections){
   for(const {startIndex,steps,sides,fine} of o.locks){
    const phase=startIndex*1.731
    const scale=(long?(o.name==='HairLocks'&&steps===16?.34:1):.072)*(fine?1.25:1)
    for(let j=1;j<=steps;j++){
     const u=j/steps,f=scale*T.MathUtils.smoothstep(u,long?.22:.58,1)
     const wave=clock*(3.3+.65*Math.sin(phase))-u*3.1+phase
     const gust=(.64+.26*Math.sin(clock*2-u)+.16*Math.sin(wave)+.08*Math.sin(2.4*wave))*w
     const dx=f*(.084*gust+.004*Math.sin(wave)+lean*(1+.18*Math.cos(phase)))
     const dz=f*(-.042*gust+.008*Math.cos(wave)*w)
     for(let k=0;k<sides;k++){
      const i=(startIndex+j*sides+k)*3
      attr.array[i]=base[i]+dx;attr.array[i+1]=base[i+1]+Math.abs(dx)*.16;attr.array[i+2]=base[i+2]+dz
     }
    }
   }
   attr.needsUpdate=true
  }
 }
}
