import * as T from 'three'
import {breakdance} from './breakdance.js'
import breathing from './motions/clip2.js'

// Gallery-local coordinates. Both stands stay planted while the singers move.
function stand(height){
 const pole=new T.Group()
 pole.name='Galerie · Standmikrofon'
 const metal=(color,roughness)=>new T.MeshStandardMaterial({color,metalness:.74,roughness})
 const iron=metal(0x282123,.38),brass=metal(0xb78a4c,.26)
 const grille=new T.MeshStandardMaterial({color:0x393435,roughness:.86})
 function ring(parent,mat,y,r,h,top=r){
  const piece=new T.Mesh(new T.CylinderGeometry(top,r,h,18),mat)
  piece.position.y=y;parent.add(piece)
 }
 ring(pole,iron,.015,.133,.03,.107)
 ring(pole,brass,.031,.105,.006)
 ring(pole,iron,.49,.014,.92)
 ring(pole,brass,.954,.02,.055)
 ring(pole,iron,(height+.95)/2,.01,height-.95)
 ring(pole,brass,height-.042,.017,.065)
 const capsule=new T.Group()
 capsule.position.y=height
 capsule.rotation.x=-.19
 pole.add(capsule)
 ring(capsule,brass,0,.036,.122)
 ring(capsule,grille,.003,.037,.091)
 for(let i=-3;i<=3;i++)ring(capsule,brass,.003+i*.013,.038,.004)
 for(const sign of [-1,1]){
  const cap=new T.Mesh(new T.SphereGeometry(.036,18,8),brass)
  cap.position.y=sign*.06;cap.scale.y=.39;capsule.add(cap)
 }
 return pole
}

function vocalist({scene,animations},east){
 const stage=new T.Group(),body=new T.Group()
 stage.name=east?'Galerie · East Girl':'Galerie · Veyra'
 stage.position.set(east?-.65:.65,3.10,-3.36)
 body.scale.setScalar(east?1.035:.92)
 body.position.set(east?-.033:0,east?.036:-.004,0)
 body.rotation.y=east?-.079:-.135
 body.add(scene)
 stage.add(body)
 const mic=stand(east?1.542:1.591)
 mic.position.set(east?.015:-.093,0,east?.235:.277)
 stage.add(mic)
 const faces=[]
 scene.traverse(o=>{
  if(o.name.startsWith('StageMic'))o.visible=false
  if(o.isSkinnedMesh)o.frustumCulled=false
  if(o.morphTargetDictionary)faces.push(o)
 })
 // Bake the idle clip before the gallery transforms are evaluated.
 const idle=east?breakdance(scene,'east',breathing):animations.find(a=>a.name==='Veyra_Idle')
 const mixer=new T.AnimationMixer(scene)
 mixer.clipAction(idle).play()
 const chest=scene.getObjectByName(east?'mixamorigSpine2_51':'chest')
 const neck=scene.getObjectByName(east?'mixamorigNeck_2':'neck')
 const chestBase=chest.quaternion.clone(),neckBase=neck.quaternion.clone()
 const delta=new T.Quaternion(),euler=new T.Euler()
 const tilt=(joint,x,y,z)=>{
  joint.quaternion.multiply(delta.setFromEuler(euler.set(x,y,z)))
 }
 const phase=east?.18:1.06
 const {sin,cos,PI}=Math
 function animate(t,beat,energy){
  // Absolute sampling keeps seeking and offline exports independent of frame rate.
  chest.quaternion.copy(chestBase);neck.quaternion.copy(neckBase)
  mixer.setTime(east?.63+.53*sin(t*.71):1.24+.98*sin(t*.48+.66))
  chestBase.copy(chest.quaternion);neckBase.copy(neck.quaternion)
  const sway=sin(beat*PI/2+phase),pulse=cos(beat*2*PI+phase*.28)
  tilt(chest,.014*sin(t*2.1+phase)+.036*energy,.024*sway,.052*sway)
  tilt(neck,.024*pulse-.045*energy,.065*sin(t*.84+phase),-.031*sway)
  const open=energy*(.72+.18*sin(beat*PI*3.1+phase)+.10*sin(t*16.1))
  const round=.5+.5*cos(t*4.4+phase)
  const blink=Math.max(0,1-Math.abs(((t+phase*2)%(east?3.81:4.63))-.16)/.102)
  for(const face of faces){
   const keys=face.morphTargetDictionary,weights=face.morphTargetInfluences
   const set=(key,v)=>{if(keys[key]!=null)weights[keys[key]]=v}
   set('jawOpen',open*(east?.86:.55))
   if(east){
    set('mouthFunnel',open*round*.55)
    for(const side of ['Left','Right']){
     set('mouthSmile'+side,.1+open*(1-round)*.29)
     set('mouthLowerDown'+side,open*.21)
     set('eyeBlink'+side,blink)
    }
   }else{
    set('O',open*round*.53)
    set('AA',open*(1-round)*.51)
    set('smile',.13+.14*open)
    set('blink.L',blink);set('blink.R',blink)
   }
  }
 }
 animate(0,0,0)
 return {stage,animate}
}

export async function choir(loader,room){
 const pair=await Promise.all(['EastGirl','Veyra'].map(async name=>{
  const glb=await loader.loadAsync((name==='EastGirl'?'./saloon-':'./')+name+'.glb')
  return vocalist(glb,name==='EastGirl')
 }))
 for(const singer of pair)room.add(singer.stage)
 return (t,beat,energy)=>{
  const voice=T.MathUtils.clamp(energy||0,0,1)
  for(const singer of pair)singer.animate(t,beat,voice)
 }
}
