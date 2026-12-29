import {avoidContacts} from './allein-contact.js'
import * as T from 'three'
import {room} from './allein-room.js'
import {path,glance,eyes,hands,poses} from './allein-score.js'
import {createSinger} from './singer.js'
import {createArticulation} from './articulation.mjs'
const V=T.Vector3,Q=T.Quaternion,rot=(x,y,z=0)=>new Q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const pos=o=>o.getWorldPosition(new V()),quat=o=>o.getWorldQuaternion(new Q())
const sat=x=>Math.min(1,Math.max(0,x)),ease=x=>sat(x)**2*(3-2*sat(x))
function sample(track,t){
 let i=1
 while(i<track.length-1&&track[i][0]<t)i++
 const a=track[i-1],b=track[i],k=ease((t-a[0])/(b[0]-a[0]))
 return a.slice(1).map((v,j)=>v+(b[j+1]-v)*k)
}
const wrists=[-1,1].map(s=>hands.map(([time,r,l=r])=>{
 const pose=s<0?r:l
 const [x,y,z]=poses[pose]
 return [time,s*x,y,z,Number(pose==='heart'),Number(pose==='cell')]
}))
const shots=[[0,3.8,.78,.28],[16,3.8,-.52,-.17],[32,1.66,1,.29],[38,2.65,.84,.38],[41,3.87,.74,.36],[52,2.32,1,-.21],[60,4.35,.61,-.3],[72,2.8,.87,.15],[76,3.92,.76,.19],[85,4.15,.62,-.52],[93,2.55,1,.18],[104,3.47,.72,-.22],[116,4.5,.51,-.18],[121,3.8,-.35,-.18],[126,3.35,1.56,.32],[135,2.94,.97,.16],[144,3.92,.7,.29],[149,2.36,1,.12],[156,4.3,.62,-.13],[166,3.8,.79,-.26],[176,4.32,.63,-.52],[189,2.86,1,.25],[199,2.1,1,.1],[215,1.74,1,-.12],[225,2.33,1,-.17],[235,4.3,.78,.06],[248,3.9,-.35,-.15],[257,4.4,.51,-.24],[267,3.21,.86,-.25],[275,2.84,1,.16],[286,3.17,.92,.28],[296,4.32,-.18,-.16],[299,3.8,.78,.28],[312,1.87,1,-.15],[319,2.23,1,-.17]]
const glow=[[0,0,1],[19,0,1],[32,.1,.2],[73,.12,0],[76,1,0],[101,.92,0],[107,.09,.16],[162,.13,.05],[166,1,0],[192,1,0],[197,0,.8],[220,0,.8],[239,1,0],[290,1,0],[297,0,1],[319,0,1]]
export async function createAllein(loader){
 const {scene,camera,light}=room(),{scene:model,parser}=await loader.loadAsync('./thai.glb')
 // Electron can reject blob URLs for embedded images. Decode the original
 // diffuse bitmap from the GLB in that case, keeping the glTF UV convention.
 const missing=new Set()
 model.traverse(o=>{if(o.isMesh&&!o.material.map)missing.add(o.material)})
 if(missing.size){
  const def=parser.json
  const tex=def.materials[0].pbrMetallicRoughness.baseColorTexture.index
  const img=def.images[def.textures[tex].source]
  const bytes=await parser.getDependency('bufferView',img.bufferView)
  const bitmap=await createImageBitmap(new Blob([bytes],{type:img.mimeType}),{premultiplyAlpha:'none'})
  const map=new T.Texture(bitmap)
  map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true
  for(const mat of missing)mat.map=map
 }
 scene.add(model)
 const bones={},base={},face=[],art=createArticulation()
 model.traverse(o=>{
  if(o.isBone){const name=o.name.replace(/^mixamorig:?/,'');bones[name]=o;base[name]={p:pos(o),q:quat(o)}}
  if(o.morphTargetDictionary)face.push(o)
 })
 createSinger(model,'thai',{mouth:[0,1.559,.154]})(new Q(),0,'Sing',{glasses:false},0)
 function set(n,q){
  const b=bones[n]
  b.quaternion.copy(quat(b.parent).invert()).multiply(q).multiply(base[n].q)
 }
 function solve(a,b,c,to,pole,yaw){
  const origin=pos(bones[a]),dir=to.clone().sub(origin)
  const u=base[b].p.clone().sub(base[a].p),v=base[c].p.clone().sub(base[b].p)
  const d=T.MathUtils.clamp(dir.length(),Math.abs(u.length()-v.length())+.002,u.length()+v.length()-.001)
  dir.normalize()
  const along=(u.lengthSq()-v.lengthSq()+d*d)/(2*d)
  const mid=pole.addScaledVector(dir,-pole.dot(dir)).normalize().multiplyScalar(Math.sqrt(Math.max(0,u.lengthSq()-along*along))).addScaledVector(dir,along)
  function align(n,bind,dest){
   const q=new Q().setFromUnitVectors(bind.normalize().applyQuaternion(yaw),dest.normalize()).multiply(yaw)
   set(n,q);return q
  }
  align(a,u,mid.clone())
  return align(b,v,dir.multiplyScalar(d).sub(mid))
 }
 const x=.344,z=-.235
 const feet=[-1,1].map(s=>({x:x+s*.139,z:z-.079,lift:0}))
 let last=-1
 function draw(renderer,t,voice,aspect,audit,ballad,frame,render){
  const [bend,yaw,lean]=ballad?[ballad.bend,ballad.yaw,ballad.lean]:sample(path,t),[flare,quiet]=ballad?[ballad.flare,ballad.quiet]:sample(glow,t)
  const [pitch,look]=ballad?[ballad.pitch,ballad.look]:sample(eyes,t),focus=ballad?.focus??sample(glance,t)[0],eye=ballad?.eye??sample(glance,t+.17)[0]
  const beat=ballad?.beat??(t-76.2)*Math.PI*128/60,sway=(.48+.52*flare)*Math.sin(beat*.5)
  const pulse=Math.sin(beat)*(.008+.013*flare)*(1-quiet),breath=Math.sin(3*t)*.012
  const height=1.043-bend-.018*Math.abs(sway)
  const waist=rot(0,yaw*.27),upper=rot(lean+breath+pulse,yaw+.061*sway,-.046*sway+.014*Math.sin(t*2.7))
  bones.Hips.position.copy(bones.Hips.parent.worldToLocal(new V(x+.029*sway,height,z)))
  set('Hips',rot(lean*.22,yaw*.27,-.031*sway))
  for(const [i,n] of ['Spine','Spine1','Spine2'].entries())set(n,waist.clone().slerp(upper,(i+1)/3))
  const amount=Math.abs(focus)
  const turn=T.MathUtils.clamp((yaw+look)*(1-amount)+1.45*focus,yaw-1.04,yaw+1.04)
  const nod=T.MathUtils.lerp(pitch,focus<0?.48:.35,amount)
  const head=rot(nod+.23*lean+breath+pulse,turn+.045*Math.sin(t*1.52),.068*Math.sin(t*1.03)-.035*sway)
  set('Neck',upper.clone().slerp(head,.46));set('Head',head)
  const center=pos(bones.LeftArm).lerp(pos(bones.RightArm),.5)
  const arms=[]
  for(const [i,side] of ['Right','Left'].entries()){
   const s=i*2-1,f=feet[i]
   solve(side+'UpLeg',side+'Leg',side+'Foot',new V(f.x,.16+f.lift,f.z),new V(s*.06,0,1).applyQuaternion(waist),waist)
   set(side+'Foot',rot(0,s*.075))
   let wrist
   if(ballad){
    const name=i?ballad.style.left:ballad.style.right
    const [a,b,c]=poses.rest.map((v,j)=>T.MathUtils.lerp(v,poses[name][j],ballad.k))
    wrist=[s*a,b,c,name==='heart'?ballad.k:0,0]
   }else wrist=sample(wrists[i],t)
   const handsTrack=frame?.tracks.hands
   if(handsTrack){
    const sampleHand=name=>{
     if(!Object.hasOwn(poses,name))return wrist
     const [a,b,c]=poses[name==='heart'&&i?'rest':name]
     return [s*a,b,c,Number(name==='heart'&&!i),0]
    }
    const before=sampleHand(handsTrack.prev?.value),after=sampleHand(handsTrack.value)
    wrist=wrist.map((v,j)=>T.MathUtils.lerp(v,T.MathUtils.lerp(before[j],after[j],handsTrack.mix),handsTrack.power))
   }
   const [dx,dy,dz,heart,cell]=wrist
   const target=new V(dx,dy+breath*.56,dz+.012*sway+.012*Math.sin(2.4*t+s)).applyQuaternion(upper).add(center)
   function place(goal){
    const arm=solve(side+'Arm',side+'ForeArm',side+'Hand',goal,new V(s*.65,-1,-.39+.86*heart).applyQuaternion(upper),waist)
    const hand=side+'Hand',dir=base[hand+'Middle1'].p.clone().sub(base[hand].p).normalize()
    const aim=new V(-s*heart*.5,.92*heart+cell,-.12*heart)
    const mix=sat(heart+cell)
    if(mix>.001){
     const from=dir.applyQuaternion(arm)
     arm.premultiply(new Q().slerp(new Q().setFromUnitVectors(from,aim.normalize().applyQuaternion(upper)),mix))
    }
    set(hand,arm)
   }
   arms.push(place)
   place(target)
  }
  avoidContacts(bones,arms,audit&&((hits,probes)=>audit(hits,probes,feet.map((f,i)=>{
   const actual=pos(bones[i?'LeftFoot':'RightFoot'])
   return Math.round(1000*actual.distanceTo(new V(f.x,.16+f.lift,f.z)))
  }))))
  if(!renderer)return
  if(Math.abs(t-last)>.15)art.reset()
  const dt=T.MathUtils.clamp(t-last,.001,.05);last=t
  const v=art.sample(voice?.energy||0,voice?.bands||[],dt,.009,2.8).visemes
  const blink=Math.max(0,1-Math.abs(((t+.22*Math.sin(t*1.3))%3.84)-1.77)/.115)
  const morph={jawOpen:.82*(v.AA||0)+.46*(v.E||0)+.21*(v.I||0)+.64*(v.O||0)+.26*(v.U||0)+.12*(v.TD||0)+.14*(v.KG||0)+(v.jawOpen||0),
   mouthFunnel:(v.O||0)*.81,mouthPucker:(v.U||0)*.83,mouthClose:v.MBP||0,browInnerUp:.28+.25*flare+.09*Math.sin(t*2)}
  for(const side of ['Left','Right']){
   morph['eyeBlink'+side]=Math.max(blink,.09+quiet*.17)
   morph['eyeSquint'+side]=.12*flare
   morph['eyeLookDown'+side]=sat(nod)*.7
   const outward=side==='Left'?eye:-eye
   morph['eyeLookOut'+side]=sat(outward)*.55
   morph['eyeLookIn'+side]=sat(-outward)*.55
   morph['mouthStretch'+side]=(v.I||0)*.54+(v.E||0)*.37
   morph['mouthFrown'+side]=.14
   morph['mouthLowerDown'+side]=(v.AA||0)*.3
  }
  for(const o of face)for(const [n,k] of Object.entries(o.morphTargetDictionary))o.morphTargetInfluences[k]=sat(morph[n]||0)
  light(t,x,z,flare,quiet,feet)
  const [distance,follow,angle]=ballad?[ballad.distance,ballad.follow,ballad.angle]:sample(shots,t),d=distance*Math.max(1,1.4/aspect)
  const tx=x*follow,ty=.94+.45*sat((3.86-distance)/1.57)
  camera.aspect=aspect;camera.updateProjectionMatrix()
  camera.position.set(tx+Math.sin(angle)*d,1.38,z+Math.cos(angle)*d)
  camera.lookAt(tx,ty,z)
  if(render)render(scene,camera,model)
  else renderer.render(scene,camera)
 }
 return draw
}
