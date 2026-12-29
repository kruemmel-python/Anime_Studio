import {company,westernShow,angle} from './western-show.js'
import {cuts} from './western-score.js'
import {vocalFrame,currentDigest,musicBeat} from './vocals.js'
import {usingWav} from './sound.js'
import {disposeRoom} from './rooms.js'

const song='64a884c10c730c98f2f6bb0392d4a4b1253379c01c6f428440ac98fd4488178f'
const source=t=>{
 const f=vocalFrame(t)
 return f?[f.rms,'',f.energy,...f.bands]:null
}
export function saloonPlayer(loader){
 const panel=document.getElementById('westernTools'),label=document.getElementById('westernInfo')
 const director=document.getElementById('westernCamera'),auto=document.getElementById('westernAuto')
 let lastRoom,performer,ensemble,play,failed=false,directed=false
 function frame(room,hero,cue,t,dt,signal){
  directed=false
  const active=!!room.userData.saloonSource&&hero?.actorId==='western'
  panel.hidden=!active
  if(!active||room!==lastRoom||hero!==performer){
   if(ensemble?.crowd.parent){
    ensemble.crowd.removeFromParent()
    if(!lastRoom.userData.saloonDisposed)disposeRoom(ensemble.crowd)
   }
   ensemble=play=lastRoom=performer=null
   if(!active)return false
   lastRoom=room;performer=hero;failed=false
   label.textContent='Gäste und Sängerinnen laden …'
   const holder=room.clone(false)
   holder.clear()
   company(loader,holder).then(cast=>{
    if(room!==lastRoom||hero!==performer||room.userData.saloonDisposed){disposeRoom(holder);return}
    room.add(cast.crowd)
    ensemble=cast
    play=westernShow(hero,cast,source)
   }).catch(e=>{console.error(e);disposeRoom(holder);if(room===lastRoom)failed=true})
  }
  if(!ensemble){
   if(failed)label.textContent='Saloon-Besetzung konnte nicht geladen werden.'
   return false
  }
  const match=usingWav()&&currentDigest===song
  const show=match&&auto.checked&&!cue
  const info=show?'Banditin · East Girl & Veyra auf der Galerie':match?'Manuelle Steuerung':'Für die Show „Whoa, Jack Daniels (Bam-ba-lam)“ laden.'
  if(label.textContent!==info)label.textContent=info
  director.disabled=!show
  if(show){
   play(t,dt)
   directed=director.checked
  }else ensemble.animate(t,musicBeat(t)??t*2,signal.level,0)
  return show
 }
 function camera(cam,t){
  if(directed)angle(cam,t,cuts.findLast(c=>c[0]<=t)?.[1]??0)
 }
 return {frame,camera}
}
