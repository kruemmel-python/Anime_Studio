import {generate} from './creator/model.js'
import {actorConfig} from './creator/editor.js'
import {windSolver} from './creator/wind.js'
import {motionBank} from './motion-bank.js'
import {createSinger} from './singer.js'
import * as T from 'three'
import {civilianFeatures} from './civilian.js'
import {createEditor} from './blend-editor.js'


const cap=x=>Math.min(1,Math.max(0,x))
const pair=(n,v)=>({[n+'Left']:v,[n+'Right']:v})
const down=v=>pair('mouthLowerDown',v)
const stretch=v=>pair('mouthStretch',v)
const defaults={
 AA:{jawOpen:.88,...down(.38),...pair('mouthUpperUp',.12)},
 E:{jawOpen:.44,...stretch(.48),...down(.22)},
 I:{jawOpen:.23,...stretch(.72),...pair('mouthSmile',.14)},
 O:{jawOpen:.6,mouthFunnel:.81,jawForward:.09},
 U:{jawOpen:.2,mouthPucker:.84,mouthFunnel:.32},
 MBP:{mouthClose:1,...pair('mouthPress',.72),mouthRollLower:.18},
 FV:{jawOpen:.14,mouthRollLower:.58,...pair('mouthUpperUp',.25)},
 L:{jawOpen:.34,tongueOut:.15,...stretch(.21)},
 SZ:{jawOpen:.11,...stretch(.44),...pair('mouthUpperUp',.16)},
 TD:{jawOpen:.23,tongueOut:.09,...down(.15)},
 KG:{jawOpen:.47,...down(.21)}
}
import {createHead} from './creator/head.js'
import {recipe} from './creator/model.js'
export const actors={
 arkit:{name:'ARKit · Testkopf',file:null,focus:.013},
 civil:{name:'Civilian Girl',file:'CivilianGirl',focus:1.824,mouth:[0,1.781,.084]},
 east:{name:'East Girl',file:'EastGirl',focus:1.59,mouth:[.047,1.541,.112]},
 orange:{name:'Girl in Orange',file:'orange',focus:1.602,mouth:[0,1.561,.154]},
 thai:{name:'Thailand Girl',file:'thai',focus:1.601,mouth:[0,1.559,.154]},
 female3d:{name:'Female 3D',file:'female3d',focus:1.494,mouth:[0,1.456,.101]},
 western:{name:'Western · Banditin',file:'western',focus:1.695,mouth:[0,1.644,.133]},
 business:{name:'Business Girl',file:'business',focus:1.658,mouth:[0,1.623,.118]}
}
export async function testHead(loader,actorId='arkit',design){
 const config=design?actorConfig(design):actors[actorId],full=actorId!=='arkit',east=actorId==='east'
 const model=!full?createHead(recipe({style:"studio"})):design?generate(design):(await loader.loadAsync('./'+config.file+'.glb')).scene
 const wind=design?windSolver(model):null
 const meshes=[]
 model.traverse(o=>{if(o.isMesh&&o.morphTargetDictionary)meshes.push(o)})
 const keys=[...new Set(meshes.flatMap(m=>Object.keys(m.morphTargetDictionary)))].filter(n=>!n.includes('.'))
 if(keys.length!==52)throw Error('ARKit-Testkopf unvollständig')
 const scene=new T.Group()
 if(actorId==='civil')civilianFeatures(model)
 const bank=full?motionBank(model,actorId,config.mouth):null
 const turn=full?createSinger(model,actorId,config):null
 if(east){scene.rotation.y=-.175;scene.position.y=.032}
 if(turn)turn(new T.Quaternion(),0,'Idle',{},0)
 if(!full){scene.position.y=1.72;model.position.set(0,0,0)}
 scene.add(model)
 const limitClose=p=>{p.mouthClose=Math.min(p.mouthClose,p.jawOpen*2.2)}
 let editor={sounds:defaults,frame:pose=>pose}
 const smoothed={}
 let audioMix=0,pressure=0
 return {scene,bank,name:config.name,singer:full,actorId,arkit:true,
  mount(){editor=createEditor(keys,defaults,model,actorId,config)},
  frame:i=>full?[[config.focus,.7,0],[config.focus-.235,1.81,0],[actorId==='civil'?1:.91,actorId==='civil'?3.98:3.66,0]][i]:[[1.754,.71,0],[1.73,.95,0],[1.72,1.35,0]][i],
  pose(q,x,w,index,mode,signal,dt){
   if(full){
    turn(q,x,mode,signal,dt)
    if(signal.sequence&&bank)bank.apply(signal.sequence,true)
    wind?.(dt,Math.max(design.wind,signal.creatorWind||0),signal.creatorTime)
   }
   else{scene.quaternion.copy(q);scene.position.x=x}
   const v=n=>w[index[n]]||0
   const live=signal.channels
   const lips=document.getElementById('lips')?.checked??true
   const demo=mode==='SpeechDemo'||mode==='Laugh'
   const activity=cap((signal.level-.015)/.14)
   audioMix+=((signal.mic?activity:0)-audioMix)*(1-Math.exp(-dt*32))
   const out={jawOpen:v('jawOpen'),...pair('mouthSmile',v('smile')),
    ...pair('browOuterUp',v('browRaise')),browInnerUp:v('browRaise')*.6,
    ...pair('cheekSquint',v('cheekLift')),...pair('noseSneer',v('nasalFlare')*.4)}
   for(const [id,shape] of Object.entries(editor.sounds)){
    const value=v(id)
    if(value>0)for(const [n,k] of Object.entries(shape))out[n]=(out[n]||0)+value*k
   }
   for(const side of ['Left','Right']){
    const s=side[0],dir=side==='Left'?1:-1
    out['eyeBlink'+side]=v('blink.'+s)
    out['eyeSquint'+side]=v('squint.'+s)
    out['eyeLookOut'+side]=cap(dir*v('gazeLR'))
    out['eyeLookIn'+side]=cap(-dir*v('gazeLR'))
    out['eyeLookUp'+side]=cap(v('gazeUD'))
    out['eyeLookDown'+side]=cap(-v('gazeUD'))
   }
   for(const n of keys){
    let value=cap(out[n]||0)
    const mouth=/^(mouth|jaw|tongue)/.test(n)
    if(live&&!demo&&!n.startsWith('eyeBlink')&&(!mouth||(!signal.vocalOnly&&lips))&&n in live){
     const mix=mouth?1-.64*audioMix:1
     value+=mix*(cap(live[n]*signal.power)-value)
    }
    if(n==='mouthClose'){
     // Keep the requested pressure separate from the geometrically limited pose.
     pressure+=(value-pressure)*(1-Math.exp(-dt*(value>pressure?65:42)))
     smoothed[n]=pressure
    }else{
     const fast=n.startsWith('eyeBlink')||mouth&&(!live||demo||signal.vocalOnly)
     smoothed[n]=fast?value:(smoothed[n]||0)+(value-(smoothed[n]||0))*(1-Math.exp(-dt*38))
    }
   }
   const constrained=full?{...smoothed}:smoothed
   if(full){
    // Avoid adding the demo's base jaw displacement twice to open vowels.
    if(actorId==='business')constrained.jawOpen*=.67
    const extra=Math.max(0,constrained.jawOpen-.62)
    constrained.jawOpen-=extra*.54
    const seal=constrained.mouthClose
    constrained.jawOpen*=1-.8*seal
    for(const side of ['Left','Right']){
     constrained['mouthLowerDown'+side]*=1-seal
     constrained['mouthUpperUp'+side]*=1-seal
    }
   }
   limitClose(constrained)
   const values=editor.frame(constrained)
   for(const m of meshes){
    const d=m.morphTargetDictionary,a=m.morphTargetInfluences
    for(const n of keys)if(n in d){
     const close=design&&/^eye(Look|Squint|Wide)/.test(n)?values['eyeBlink'+(n.endsWith('Left')?'Left':'Right')]:0
     a[d[n]]=(values[n]||0)*(1-(close||0))
    }
    if('tongueOut.001' in d)a[d['tongueOut.001']]=values.tongueOut||0
   }
  },
  dispose(){
   editor.dispose?.()
   model.traverse(m=>{
    if(!m.isMesh)return
    m.skeleton?.dispose()
    m.geometry.dispose()
    for(const t of Object.values(m.material))if(t?.isTexture)t.dispose()
    m.material.dispose()
   })
  }
 }
}
