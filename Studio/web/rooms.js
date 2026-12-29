import {village} from './village.js'
import {arena} from './onyx-arena.js'
import {stages,preferredStage,buildStage} from './memorial-stages.js'
import {surface,bloom} from './set-light.js'
import * as T from 'three'
export const rooms={
 archive:['Archiv von Lumin-Khar','Originalstudio'],
 germany:['Deutschland','Bauhaus-Geometrie'],
 japan:['Japan','Holz und Papier'],
 egypt:['Ägypten','Sandsteinportal'],
 brazil:['Brasilien','Tropischer Modernismus'],
 india:['Indien','Juwelen und Bögen'],
 norway:['Norwegen','Nordlicht und Schiefer'],
 mexico:['Mexiko','Terrakotta-Hof'],
 morocco:['Marokko','Mosaikgalerie'],
 walkueren:['Walkürenfels','Onyx · Gesang am Standmikrofon'],
 bastion:['Sternenbastion','Seraph · 84 m Flugfläche'],
 saloon:['Western-Saloon','Wilder Westen · Holz und Laternenlicht'],
 ...stages
}
const fixedRooms=new Set(['archive','bastion','walkueren','saloon'])
const saloonURL='./studios/saloon.glb'
export const genres={auto:'Automatisch',science_fiction:'Science-Fiction',fantasy:'Fantasy',historical:'Historisch',contemporary:'Modern',neutral:'Neutral'}
const mood={
 science_fiction:[0xbcdcff,1.08,.32,.4],
 fantasy:[0xffd5ec,1.1,.16,.62],
 historical:[0xffbd82,.81,.04,.89],
 contemporary:[0xfff8ef,1.27,.23,.47],
 neutral:[0xffffff,1,.08,.72]
}
const autoStyle=id=>['varek','veyra'].includes(id)?'science_fiction':/phoenix|pixellabs|noel|star|christmas|boy/.test(id)?'fantasy':/tiger-3542|bear/.test(id)?'neutral':'contemporary'
export function prepareRoom(group,key,genre,wall,interior){
 const [tint,gain,metal,rough]=mood[genre]
 const parts=[]
 group.traverse(o=>{if(o.isMesh)parts.push(o)})
 if(key==='archive'){
  for(const o of parts){const m=o.material;if('transmission' in m)m.transmission=0;m.color.multiplyScalar(1.85)}
  return group
 }
 const old=new Set(parts.map(o=>o.material))
 for(const o of parts){
  const n=o.name
  o.position.multiplyScalar(.71);o.scale.multiplyScalar(.71)
  if(n.endsWith('Backdrop')){
   wall.colorSpace=T.SRGBColorSpace
   wall.anisotropy=4
   o.receiveShadow=true
   const m=o.material=new T.MeshLambertMaterial({map:wall,color:tint,emissiveMap:wall,emissive:tint,emissiveIntensity:.13})
   m.color.multiplyScalar(gain*.63)
   const {position:p,uv}=o.geometry.attributes
   o.scale.set(3,1.95,1);o.position.y=2.5
   for(let i=0;i<p.count;i++)uv.setXY(i,.5+p.getX(i)*.3,.5+p.getY(i)*.39)
   uv.needsUpdate=true
   continue
  }
  if(n.endsWith('Floor')){
   const m=o.material=o.material.clone()
   o.scale.set(3,.71,3)
   m.emissive.set(0);m.color.multiplyScalar(.16)
   o.receiveShadow=true;m.roughness=.83;m.metalness=.14
   surface(m,'floor')
  }else{
   // Use the fitted architecture in place of coarse KR markers.
   o.removeFromParent();o.geometry.dispose()
  }
 }
 for(const m of old)m.dispose()
 const used=new Set()
 interior.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material
  o.castShadow=true;o.receiveShadow=true
  if(used.has(m))return
  used.add(m)
  const name=m.name
  const wood=/Walnut|Wenge|Oak/.test(name)
  const metalTrim=/Brass|Copper|Steel/.test(name)
  const lamp=/Lamp|Glow|Ice/.test(name)
  if(lamp){
   m.emissiveIntensity*=.58;m.color.multiplyScalar(.47)
   if(genre==='science_fiction'&&key!=='egypt')m.emissive.lerp(new T.Color(0x87edff),.52)
   if(genre==='fantasy')m.emissive.lerp(new T.Color(0xff673a),.39)
   if(genre==='historical')m.emissive.multiply(new T.Color(0xff994a))
   if(genre==='contemporary')m.emissive.lerp(new T.Color(0xffe6c6),.61)
  }else{
   m.color.multiplyScalar(gain*.87).multiply(new T.Color(tint))
   if(metalTrim){
    m.emissive.copy(m.color).multiplyScalar(.22)
    if(genre==='science_fiction'&&name==='Brass')m.emissive.set(0x543b19)
    if(genre==='fantasy')m.emissive.set(0x88451c)
    if(genre==='historical')m.color.multiply(new T.Color(0xd67f54))
    if(genre==='contemporary')m.color.lerp(new T.Color(0xb6b8bf),.52)
   }
   m.metalness=T.MathUtils.lerp(m.metalness,metal,.18)
   m.roughness=T.MathUtils.lerp(m.roughness,rough,.24)
   surface(m,wood?'wood':metalTrim?'metal':'stone')
  }
 })
 group.add(interior)
 bloom(group,key,genre)
 return group
}
export function disposeRoom(group){
 if(group.userData.saloonSource)group.userData.saloonDisposed=true
 const geometry=new Set(),materials=new Set(),textures=new Set(),images=new Set()
 group.traverse(o=>{
  if(o.isSkinnedMesh)o.skeleton?.dispose()
  if(o.isInstancedMesh||o.isLight)o.dispose?.()
  if(o.isMesh||o.isPoints||o.isLine)geometry.add(o.geometry)
  if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)
 })
 geometry.forEach(g=>g.dispose())
 for(const m of materials){
  for(const [key,value] of Object.entries(m))if(value?.isTexture&&key!=='envMap')textures.add(value)
  m.dispose()
 }
 for(const texture of textures){
  if(group.userData.saloonSource&&texture.image?.close)images.add(texture.image)
  texture.dispose()
 }
 for(const image of images)image.close()
}
export async function makeRoom(loader,key,style){
 if(key==='saloon'){
  const source=loader.manager.resolveURL(saloonURL)
  const {scene}=await loader.loadAsync(saloonURL)
  scene.userData.saloonSource=source
  scene.traverse(o=>{
   // Match the photometric Blender lights to KRYTH's studio exposure.
   if(o.isPointLight)o.intensity/=1450
   if(!o.isMesh)return
   o.receiveShadow=true
   if(o.name==='Fundament')o.material=new T.MeshBasicMaterial({color:0x1e1009})
   if(o.material.name==='Dielen'){
    // Keep the blue studio rim light off the worn, matte floor.
    const original=o.material
    o.material=new T.MeshPhysicalMaterial({map:original.map,vertexColors:true,roughness:.88,specularIntensity:.035})
    original.dispose()
   }
  })
  return scene
 }
 if(key==='walkueren')return village(loader)
 if(key==='bastion')return arena()
 if(Object.hasOwn(stages,key))return buildStage(key,style)
 const url=key==='archive'?'./Archiv.glb':'./studios/'+key+'-'+style+'.glb'
 const glb=await loader.loadAsync(url)
 try{
  if(key==='archive')return prepareRoom(glb.scene,key,style)
  const wall=await new T.TextureLoader().loadAsync('./studios/'+key+'.webp')
  let craft
  try{craft=await loader.loadAsync('./studios/'+key+'-craft.glb')}
  catch(e){wall.dispose();throw e}
  return prepareRoom(glb.scene,key,style,wall,craft.scene)
 }catch(e){disposeRoom(glb.scene);throw e}
}
export function roomShadows(renderer,world){
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.shadowMap.autoUpdate=false
 renderer.shadowMap.needsUpdate=true
 const key=world.children.find(l=>l.isDirectionalLight)
 key.castShadow=true
 key.shadow.mapSize.set(2048,2048)
 Object.assign(key.shadow.camera,{left:-5,right:5,bottom:-4,top:4,near:.1,far:16})
 key.shadow.camera.updateProjectionMatrix()
 key.shadow.normalBias=.009;key.shadow.bias=-.00015;key.shadow.radius=3
}
export function setupRooms(world,loader,original,renderer){
 const $=id=>document.getElementById(id)
 let presenter='varek',active=prepareRoom(original,'archive','neutral'),chosen='archive',style='auto',pending,serial=0
 const dialog=$('studioLibrary'),grid=$('roomGrid'),genre=$('roomStyle')
 const storage=id=>'kryth.studio.v1.'+id
 const resolve=(id,s)=>s==='auto'?autoStyle(id):s
 const error=$('roomError')
 const label=()=>{$('roomName').textContent=rooms[chosen][0];$('roomDetails').textContent=fixedRooms.has(chosen)?rooms[chosen][1]:genres[resolve(presenter,style)]}
 function mark(){
  for(const button of grid.children)button.setAttribute('aria-pressed',String(button.dataset.room===pending))
  genre.disabled=fixedRooms.has(pending)
  $('roomNote').textContent=genre.disabled?rooms[pending][1]:rooms[pending][1]+' · '+genres[resolve(presenter,genre.value)]
 }
 for(const [key,[country,title]] of Object.entries(rooms)){
  const b=document.createElement('button')
  b.type='button';b.dataset.room=key
  b.innerHTML=(key==='bastion'?'<div style="background:radial-gradient(circle at 34% 39%,#ffecd3 0 7%,transparent 7.5%),linear-gradient(#181833,#ae5e72 65%,#211d34 66%);height:clamp(72px,13vh,124px)"></div>':'<img alt="" src="./studios/thumb-'+key+'.webp">')+'<span>'+country+'</span><small>'+title+'</small>'
  b.onclick=()=>{pending=key;mark()}
  grid.append(b)
 }
 for(const [key,name] of Object.entries(genres))genre.add(new Option(name,key))
 genre.onchange=mark
 async function choose(key,s,id,save){
  const seq=++serial
  const changedSource=key==='saloon'&&active.userData.saloonSource!==loader.manager.resolveURL(saloonURL)
  if(key!==chosen||changedSource||!fixedRooms.has(key)&&resolve(id,s)!==resolve(presenter,style)){
   const next=await makeRoom(loader,key,resolve(id,s))
   if(seq!==serial){disposeRoom(next);return false}
   renderer.shadowMap.needsUpdate=true
   world.add(next);world.remove(active);disposeRoom(active);active=next
  }
  presenter=id;chosen=key;style=s;label()
  if(save)localStorage.setItem(storage(id),JSON.stringify({key,style:s}))
  return true
 }
 async function restore(id){
  let saved
  try{saved=JSON.parse(localStorage.getItem(storage(id)))}catch{}
  const valid=saved&&Object.hasOwn(rooms,saved.key)&&Object.hasOwn(genres,saved.style)
  const fallback=id==='western'?'saloon':id==='onyx'?'bastion':preferredStage(id)??(Object.hasOwn(stages,chosen)||['bastion','walkueren'].includes(chosen)?'archive':chosen)
  try{await choose(valid?saved.key:fallback,valid?saved.style:'auto',id,false)}
  catch(e){
   console.warn('Studiowechsel',e.message)
   if(style==='auto')style=resolve(presenter,style)
   presenter=id;label()
   $('roomDetails').textContent='Studio nicht geladen'
  }
 }
 $('rooms').onclick=()=>{
  if($('character').disabled)return
  pending=chosen;genre.value=style;error.textContent=''
  $('roomWho').textContent='Für '+$('character').selectedOptions[0].textContent
  mark();dialog.showModal()
 }
 // The browser queues the close event. Only an explicit cancellation invalidates an in-flight load.
 dialog.oncancel=()=>{serial++}
 $('roomClose').onclick=()=>{serial++;dialog.close()}
 $('roomApply').onclick=async()=>{
  $('roomApply').disabled=true
  try{if(await choose(pending,genre.value,presenter,true))dialog.close()}
  catch(e){console.error(e);error.textContent='Studio konnte nicht geladen oder gespeichert werden.'}
  finally{$('roomApply').disabled=false}
 }
 dialog.onclose=()=>{$('rooms').blur()}
 label()
 return {restore,choose,snapshot:()=>({key:chosen,style,presenter,genre:resolve(presenter,style)}),get active(){return active}}
}


