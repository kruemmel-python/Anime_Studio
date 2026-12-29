import * as T from 'three'
import {installFilm,busy,by as $,options} from './film-ui.js'
import {editLanes} from './film-lanes.js'
import {tracks,validateTracks,scoreAt,eventAt,makeTracks,feelings,clamp} from './film-score.mjs'
import {spokenFrame,audioAt,analyseSong,features,decode} from './film-analysis.js'
import {performEmotion} from './film-performance.js'
import {createDirector,planStory} from './director.js'
import {rooms,makeRoom,disposeRoom} from './rooms.js'
import {usingWav,file,isRecording} from './sound.js'
import {vocalFrame,musicBeat} from './vocals.js'
import {exportVideo,dimensions} from './film-export.js'
import {createEnsemble} from './ensemble.js'

const settings={Mood:'auto',Persona:'natural',Camera:'manual',Light:'off',Style:'clean',Weather:'off',Wind:0,Dof:0,Story:false,Reflections:false,Shadows:false,Format:'16:9',Size:'720',Text:''}
export function createFilm({timeline,renderer,world,anchor,camera,loader,sets,animate}){
 installFilm()
 const director=createDirector(renderer)
 const curtain=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const shade=new T.MeshBasicMaterial({color:0x000000,transparent:true,depthTest:false,depthWrite:false})
 lens.position.z=1;curtain.add(new T.Mesh(new T.PlaneGeometry(2,2),shade))
 const ensemble=createEnsemble({world,anchor,camera,loader})
 ensemble.mount($('ensembleSlot'))
 const defs=tracks(rooms),mounted=new Map()
 const blank=()=>({tracks:validateTracks({},defs),mute:{},settings:{...settings},analysis:null})
 let data=blank(),key='',source=null,exporting=false,activeFrame=null,volumeWas=null,job=null
 const state=()=>data
 const status=s=>$('filmStatus').textContent=s
 const lanes=editLanes(timeline,defs,state,save)
 const idFor=f=>f?'film1:'+JSON.stringify([f.name,f.size,f.lastModified]):'film1:live'
 function save(){
  if(!key)return
  try{localStorage.setItem(key,JSON.stringify({...data,analysis:null}))}
  catch{status('Speicher voll · Projekt als Datei sichern')}
 }
 function read(input={}){
  const next=blank()
  next.tracks=validateTracks(input.tracks,defs)
  for(const name of Object.keys(defs))next.mute[name]=input.mute?.[name]===true
  for(const [name,def] of Object.entries(settings)){
   const el=$('film'+name),v=input.settings?.[name]
   if(typeof def===typeof v&&(el.tagName!=='SELECT'||Array.from(el.options).some(o=>o.value===v))){
    next.settings[name]=typeof v==='number'?clamp(v):name==='Text'?v.slice(0,80000):v
   }
  }
  const a=input.analysis
  if(a&&Array.isArray(a.frames)&&Array.isArray(a.phrases)&&Number.isFinite(a.rate)&&a.rate>0&&a.rate<200&&
   a.frames.every(f=>Array.isArray(f)&&f.length===5&&f.every(Number.isFinite))&&a.phrases.every(p=>Number.isFinite(p?.time)&&typeof p.text==='string'&&Object.hasOwn(feelings,p.emotion)))next.analysis=a
  return next
 }
 function paint(){
  for(const [name,v] of Object.entries(data.settings)){
   const el=$('film'+name)
   if(typeof v==='boolean')el.checked=v
   else el.value=v
  }
  lanes.reset()
  $('analysisResult').textContent=data.analysis?.phrases.map(p=>Math.round(p.time)+' s · '+feelings[p.emotion]+(p.chorus?' (Refrain)':'')).join(' / ')||''
 }
 function switchSource(f){
  const id=idFor(f)
  if(source===f&&key===id)return
  if(job)job.abort()
  source=f;key=id
  try{data=read(JSON.parse(localStorage.getItem(id)||'{}'))}catch{data=blank()}
  paint()
 }
 for(const name of Object.keys(settings)){
  const el=$('film'+name)
  el.oninput=()=>{
   data.settings[name]=typeof settings[name]==='boolean'?el.checked:typeof settings[name]==='number'?+el.value:el.value
   save()
  }
 }
 function toggle(on){
  document.body.classList.toggle('filmEdit',on)
  $('filmControls').hidden=$('filmLanes').hidden=!on
  $('clipPanel').classList.toggle('filming',on)
  $('filmTab').classList.toggle('selected',on)
  $('clipsTab').classList.toggle('selected',!on)
  if(on)lanes.draw()
 }
 $('filmTab').onclick=()=>toggle(true);$('clipsTab').onclick=()=>toggle(false)
 file.addEventListener('song',e=>switchSource(e.detail))
 file.addEventListener('loadedmetadata',()=>lanes.draw())
 switchSource(null)
 async function run(label,task){
  if(job)return
  if(!source||!usingWav()){status('Bitte eine WAV oder MP3 laden.');$('choose').click();return}
  if(!timeline.ready()||!Number.isFinite(file.duration)){status('Bitte die Audioanalyse abwarten.');return}
  if(isRecording()){status('Bitte die Aufnahme beenden.');return}
  timeline.pause()
  const controller=job=new AbortController(),popup=busy(label,controller)
  try{await task(controller.signal,popup.update)}
  catch(e){status(controller.signal.aborted?'Abgebrochen':e.message);if(!controller.signal.aborted)console.error(e)}
  finally{popup.close();job=null}
 }
 async function analyse(signal,update,all){
  const result=await analyseSong(source,data.settings.Text,update,signal)
  signal.throwIfAborted()
  if(data.settings.Mood!=='auto')for(const p of result.phrases)p.emotion=data.settings.Mood
  const generated=makeTracks(result.phrases,file.duration,defs,planStory,data.settings.Story)
  if(all&&!timeline.active())await timeline.choreograph($('seqTemplate').value==='ballad')
  signal.throwIfAborted()
  lanes.remember();data.analysis=result
  for(const name of all?['face','body','hands','eyes','camera','light','story']:['face'])data.tracks[name]=generated[name]
  if(all){
   if(data.settings.Camera!=='manual'&&data.settings.Camera!=='auto')data.tracks.camera=[]
   if(data.settings.Light!=='off'&&data.settings.Light!=='auto')data.tracks.light=[]
  }
  $('analysisResult').textContent=result.phrases.map(p=>Math.round(p.time)+' s · '+feelings[p.emotion]+(p.chorus?' (Refrain)':'')).join(' / ')
  save();lanes.deselect();timeline.seek(0)
  status(result.phrases.length+(result.phrases.length===1?' Abschnitt · ':' Abschnitte · ')+(all?'Regie erstellt':'Mimik erstellt')+' · als .kryth sichern')
 }
 $('filmAnalyse').onclick=()=>run('Gefühle erkennen',(s,p)=>analyse(s,p,false))
 $('createFilm').onclick=()=>run('Musikvideo erstellen',(s,p)=>analyse(s,p,true))
 function roomList(){
  const genre=sets.snapshot().genre
  return [...new Set(data.tracks.room.map(e=>e.value).filter(k=>k!=='base'))].map(key=>({key,genre}))
 }
 function loadRoom(key){
  const genre=sets.snapshot().genre,id=key+'-'+genre
  if(!mounted.has(id)){
   const entry={group:null}
   entry.ready=makeRoom(loader,key,genre).then(group=>entry.group=group).catch(e=>{entry.error=e;status('Bühne konnte nicht geladen werden')})
   mounted.set(id,entry)
  }
  return mounted.get(id)
 }
 function volume(t){return data.mute.music?0:eventAt(data.tracks.music,t)?.power??1}
 function begin(signal,t,dt,solo){
  ensemble.resetFrame()
  const enabled=timeline.open()&&(!source||usingWav()),a=enabled?scoreAt(data,t):{}
  if(enabled&&data.mute.voice)a.voice={value:'auto',power:0}
  if(enabled&&usingWav()&&(data.tracks.music.length||data.mute.music)){
   volumeWas??=file.volume;file.volume=volume(t)
  }else if(volumeWas!==null){file.volume=volumeWas;volumeWas=null}
  const music=enabled?audioAt(data.analysis,t):{}
  const beat=usingWav()?musicBeat(t)??t*1.6:t*1.6
  if(data.analysis&&enabled)Object.assign(signal,music)
  if(enabled&&!data.analysis&&signal.bands){
   const b=signal.bands
   signal.bass=clamp((b[0]||0)/255)
   signal.brightness=clamp(((b[6]||0)+(b[7]||0))/510)
  }
  const controls=enabled?data.settings:settings
  activeFrame={t,dt,tracks:a,beat,personality:controls.Persona,solo,controls,signal,music}
  if(enabled){
   lanes.update()
   if(!a.room&&data.tracks.room[0]?.time-t<4&&!data.mute.room&&data.tracks.room[0].value!=='base')loadRoom(data.tracks.room[0].value)
   if(a.room?.end!=null&&a.room.end-t<4){
    const next=eventAt(data.tracks.room,a.room.end)
    if(next?.value&&next.value!=='base')loadRoom(next.value)
   }
  }
  const phrases=enabled&&data.analysis?.phrases
  const chorus=phrases?.length?phrases.findLast(p=>p.time<=t)?.chorus:false
  ensemble.route(signal,t,a.voice?.value||'auto',chorus&&!a.voice)
  if(a.voice){
   ensemble.scaleHarmony(a.voice.power)
   signal.level*=a.voice.power
   signal.visemes=Object.fromEntries(Object.entries(signal.visemes).map(([id,v])=>[id,v*a.voice.power]))
  }
  return activeFrame
 }
 function render(scene,cam,actor,mode){
  const frame=activeFrame
  const {controls:s,t,dt,tracks:a,signal,beat,music}=frame
  const transition=a.room&&a.room.mix<1
  const key=transition&&a.room.mix<.5?a.room.prev?.value:a.room?.value,swap=key&&key!=='base'?loadRoom(key).group:null
  const hidden=[]
  if(swap){
   for(const node of frame.solo?[...scene.children]:[sets.active])if(node!==actor&&!node.isLight&&node.visible){node.visible=false;hidden.push(node)}
   scene.add(swap);swap.updateCandles?.(t)
  }
  const story=a.story?.value??(s.Story?'auto':'off'),duration=timeline.duration()
  const options={time:t,duration,beat,tracks:a,voice:signal.level,energy:music.energy??signal.level,emotion:a.face?.value??'neutral',
   camera:a.camera?.value??s.Camera,weather:a.weather?.value??s.Weather,intensity:a.weather?.power??.65,
   light:a.light?.value??s.Light,lightStart:a.light?.time,lightEnd:a.light?.end??duration,
   style:s.Style,story,storyStart:a.story?.time,storyEnd:a.story?.end??duration,wind:s.Wind,dof:s.Dof,
   shadows:s.Shadows,reflections:s.Reflections,lead:ensemble.speaking==='second'?1:0}
  let restore,restorePartner,detachJewelry
  try{
   ensemble.update({scene,camera:cam,actor,signal,t,dt,mode,wind:s.Wind,keepCamera:options.camera!=='manual'})
   options.actor=ensemble.lead||actor;options.partner=ensemble.partner;options.band=ensemble.band
   if(a.face||a.eyes||a.body||a.hands||s.Persona!=='natural')restore=performEmotion(options.actor,frame)
   if(options.partner&&a.face)restorePartner=performEmotion(options.partner,{...frame,personality:'natural',tracks:{face:a.face},solo:true})
   if(options.actor===actor)detachJewelry=paintNecklace(scene,actor,t,dt,exporting,frame.solo)
   director.render(scene,cam,options)
   if(transition){
    shade.opacity=a.room.powerTarget*Math.sin(Math.PI*a.room.mix)
    const auto=renderer.autoClear
    try{renderer.autoClear=false;renderer.render(curtain,lens)}finally{renderer.autoClear=auto}
   }
  }finally{
   detachJewelry?.();restorePartner?.();restore?.();ensemble.resetFrame()
   if(swap){scene.remove(swap);for(const n of hidden)n.visible=true}
  }
 }
 function size(w,h){
  const on=timeline.open()&&(data.settings.Format!=='16:9'||document.body.classList.contains('filmEdit'))
  const view=$('view')
  view.classList.toggle('filmFrame',on)
  if(!on)return [w,h]
  const [a,b]=dimensions(data.settings.Format,1080),scale=Math.min(w/a,h/b)
  const width=Math.max(2,Math.floor(a*scale/2)*2),height=Math.max(2,Math.floor(b*scale/2)*2)
  view.style.setProperty('--filmWidth',width+'px');view.style.setProperty('--filmHeight',height+'px')
  return [width,height]
 }
 $('filmExport').onclick=()=>run('Video exportieren',async(signal,progress)=>{
  for(const {key} of roomList()){
   const entry=loadRoom(key);await entry.ready;if(entry.error)throw entry.error
  }
  if(data.settings.Story||data.tracks.story.length)await director.warmup()
  const start=timeline.current()
  const speech=!vocalFrame(0)
  const pcm=speech||!data.analysis?await decode(source):null
  if(!data.analysis){
   const {frames,rate}=features(pcm)
   data.analysis={frames,rate,phrases:[]}
  }
  signal.throwIfAborted()
  exporting=true
  try{
   const saved=await exportVideo({canvas:renderer.domElement,blob:source,signal,progress,volume,
    format:data.settings.Format,size:+data.settings.Size,render:(t,w,h,dt)=>{
     timeline.frame(t);animate(t,w,h,dt,speech?spokenFrame(pcm,t):null)
    }})
   status(saved?'Video gespeichert':'Speichern abgebrochen')
  }finally{
   timeline.frame(null);timeline.seek(start);exporting=false
   renderer.setSize(2,2,false)
  }
 })
 return {ensemble,begin,render,size,get exporting(){return exporting},rooms:roomList,
  snapshot:()=>structuredClone(data),
  restore:async input=>{
   const fresh=read(input)
   key=idFor(timeline.snapshot().audio);source=timeline.snapshot().audio
   data=fresh;paint();save()
   for(const {key} of roomList())await loadRoom(key).ready
  }}
}
import {paintNecklace} from './necklace.js'
