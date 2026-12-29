import * as T from 'three'
const $=id=>document.getElementById(id)
import {clone} from 'three/addons/utils/SkeletonUtils.js'
const cache=new Map()
function thumbnails(model,tiles,previews,config){
 const queue=[...tiles.keys()].filter(k=>!previews.has(k))
 if(!queue.length)return ()=>{}
 const renderer=new T.WebGLRenderer({antialias:true})
 renderer.setSize(144,132)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,144/132,.01,2)
 scene.background=new T.Color(0x252535)
 const head=clone(model)
 head.position.set(0,0,0)
 const light=new T.DirectionalLight(0xfff4ef,2.1)
 light.position.set(-1,2,3)
 scene.add(head,light,new T.HemisphereLight(0xffffff,0xc3b7dc,1.8))
 camera.position.set(0,config.focus,.66)
 camera.lookAt(0,config.focus,0)
 let request
 function next(){
  const n=queue.shift()
  head.traverse(o=>{
   if(!o.morphTargetInfluences)return
   const a=o.morphTargetInfluences,d=o.morphTargetDictionary
   a.fill(0);a[d[n]]=1
   if(n==='tongueOut'){a[d.jawOpen]=.6;a[d['tongueOut.001']]=1}
  })
  renderer.render(scene,camera)
  const url=renderer.domElement.toDataURL()
  previews.set(n,url)
  tiles.get(n).img.src=url
  if(queue.length)request=requestAnimationFrame(next)
  else renderer.dispose()
 }
 request=requestAnimationFrame(next)
 return ()=>{cancelAnimationFrame(request);renderer.dispose()}
}
export function createEditor(keys,defaults,model,id,config){
 const store='kryth.arkit.'+(id==='arkit'?'test':id)+'.v1'
 if(!cache.has(id))cache.set(id,new Map())
 const previews=cache.get(id)
 const aside=document.querySelector('main>aside')
 const button=$('editBlend'),panel=document.createElement('section')
 panel.id='blendPanel';panel.className='panel';panel.hidden=true
 panel.innerHTML=`
 <h2>Blendshape-Editor <small>52</small><button id="leaveBlend" aria-label="Editor schließen">×</button></h2>
 <div class="br"><select id="blendMode" aria-label="Bearbeitungsmodus"><option value="live">Live · Kamera / Ton</option><option value="pose">Freie Pose</option></select><button id="zeroBlend">Null</button></div>
 <div class="br"><select id="blendGroup" aria-label="Bereich"><option value="">Alle Bereiche</option></select><button id="resetBlend">Standard</button></div>
 <div class="br"><select id="poses" aria-label="Gespeicherte Pose"><option value="">Pose laden …</option></select><button id="deletePose" aria-label="Pose löschen">Löschen</button></div>
 <div class="br"><input id="poseName" placeholder="Name der Pose" maxlength="40" aria-label="Name der Pose"><button id="saveBlend">Speichern</button></div>
 <div id="blendInfo" role="status"></div><div id="blendGrid"></div>`
 aside.after(panel)
 const mode=$('blendMode'),group=$('blendGroup'),grid=$('blendGrid'),poses=$('poses'),name=$('poseName')
 const info=s=>{$('blendInfo').textContent=s}
 const tiles=new Map(),sounds=structuredClone(defaults)
 let saved={},draft={},last={},stop,paint=0
 const clean=data=>Object.fromEntries(keys.map(k=>[k,Math.min(1,Math.max(0,Number(data?.[k])||0))]))
 try{
  const state=JSON.parse(localStorage.getItem(store)||'{}')
  saved=state.poses||{}
  for(const k of Object.keys(defaults))if(state.sounds?.[k])sounds[k]=clean(state.sounds[k])
 }catch{info('Gespeicherte Werte konnten nicht geladen werden.')}
 const sound=()=>Object.hasOwn(defaults,mode.value)
 const refresh=()=>{
  poses.length=1
  for(const k of Object.keys(saved))poses.add(new Option(k,k))
 }
 refresh()
 for(const k of Object.keys(defaults))mode.add(new Option('Laut · '+k,k))
 for(const [id,title] of Object.entries({mouth:'Lippen',jaw:'Kiefer',eye:'Augen',brow:'Brauen',cheek:'Wangen',nose:'Nase',tongue:'Zunge'}))
  group.add(new Option(title,id))
 function draw(values){
  for(const [k,{input,out,el}] of tiles){
   const v=Math.round(100*(values[k]||0))
   if(input.dataset.last===String(v))continue
   input.dataset.last=v;input.value=v;input.style.setProperty('--pct',v+'%')
   out.textContent=v+' %';el.classList.toggle('lit',v>0)
  }
 }
 function edit(k,v){
  if(mode.value==='live'){mode.value='pose';draft={...last}}
  draft[k]=v
  info('Vorschau · Änderungen noch nicht gespeichert')
  draw(draft)
 }
 for(const k of keys){
  const el=document.createElement('div')
  el.innerHTML='<button><img alt=""><span></span></button><div><input type="range" min="0" max="100" value="0"><output></output></div>'
  const img=el.querySelector('img'),input=el.querySelector('input'),out=el.querySelector('output')
  if(previews.has(k))img.src=previews.get(k)
  el.querySelector('span').textContent=k
  el.querySelector('button').title=k+' · 0 / 100 %'
  input.setAttribute('aria-label',k)
  input.oninput=()=>edit(k,+input.value/100)
  el.querySelector('button').onclick=()=>edit(k,+input.value===100?0:1)
  tiles.set(k,{img,input,out,el});grid.append(el)
 }
 group.onchange=()=>{for(const [k,t] of tiles)t.el.hidden=!k.startsWith(group.value);grid.scrollTop=0}
 mode.onchange=()=>{
  draft=sound()?{...sounds[mode.value]}:{}
  info(sound()?'Speichern übernimmt die Form für diesen Laut.':mode.value==='live'?'Regler bewegen, um die Live-Pose festzuhalten.':'Kacheln anklicken oder Regler kombinieren.')
  draw(mode.value==='live'?last:draft)
 }
 $('zeroBlend').onclick=()=>{if(!sound())mode.value='pose';draft={};draw(draft);info('Alle Regler auf null.')}
 $('resetBlend').onclick=()=>{draft=sound()?{...defaults[mode.value]}:{};if(!sound())mode.value='live';draw(mode.value==='live'?last:draft);info(sound()?'Standardform · zum Übernehmen speichern.':'Live-Steuerung aktiv.')}
 function persist(){
  try{localStorage.setItem(store,JSON.stringify({sounds,poses:saved}));refresh();info('Lokal gespeichert · '+config.name)}
  catch{info('Lokales Speichern fehlgeschlagen.')}
 }
 $('saveBlend').onclick=()=>{
  if(sound())sounds[mode.value]=clean(draft)
  else{
   const k=name.value.trim()
   if(!k){info('Bitte einen Namen für die Pose eingeben.');name.focus();return}
   saved={...saved,[k]:clean(mode.value==='live'?last:draft)}
  }
  persist()
 }
 poses.onchange=()=>{if(poses.value){name.value=poses.value;mode.value='pose';draft=clean(saved[poses.value]);draw(draft);info('Gespeicherte Pose aktiv.')}}
 $('deletePose').onclick=()=>{if(poses.value){delete saved[poses.value];persist()}}
 function open(on){
  panel.hidden=!on;aside.hidden=on
  if(on){mode.onchange();stop??=thumbnails(model,tiles,previews,config)}
  else mode.value='live'
 }
 button.hidden=false;button.onclick=()=>open(true)
 $('leaveBlend').onclick=()=>open(false)
 return {sounds,frame(values){
  last=values
  if(panel.hidden)return values
  if(mode.value!=='live')return draft
  if(performance.now()>paint){draw(values);paint=performance.now()+55}
  return values
 },dispose(){stop?.();open(false);panel.remove();button.hidden=true;button.onclick=null}}
}
