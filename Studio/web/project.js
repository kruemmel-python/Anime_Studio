import * as T from 'three'
import {creatorId,design,register} from './creator/model.js'
import {actors} from './arkit.js'
import {cast} from './cast.js'
import {rooms,genres} from './rooms.js'
import {stages} from './memorial-stages.js'
import {clipKeys,motionFile,readMotion,installMotions} from './project-motion.js'
import {file,loadWav,usingWav,isRecording} from './sound.js'

const $=id=>document.getElementById(id)
const chunkSize=4*1024**2
const request=(op,value)=>studio.project(op,value)
const fingerprint=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('')
const basename=(s='')=>s.replace(/\.[^.]+$/,'')
const fail=message=>{throw Error(message)}
const fields=['wavMode','headMusic','musicPower','power','lips','laugh','outfit','genre','showGlasses','stageHeadset','onyxWeapon','syncOffset','seqTemplate','westernAuto','westernCamera']
const actorKey=value=>cast[Number(value)]&&value!==''?cast[Number(value)][1]:value||'varek'
const controlValue=e=>e.type==='checkbox'?e.checked:e.value
const controls=()=>Object.fromEntries(fields.filter(id=>$(id)).map(id=>[id,controlValue($(id))]))
function applyControls(data){
 for(const id of fields){
  const element=$(id),value=data?.[id]
  if(!element||value==null)continue
  if(element.type==='checkbox')element.checked=value===true
  else{
   if(typeof value!=='string')continue
   if(element.tagName==='SELECT'&&![...element.options].some(o=>o.value===value))continue
   element.value=value
  }
  if(id!=='wavMode'){
   element.dispatchEvent(new Event('input'))
   element.dispatchEvent(new Event('change'))
  }
 }
}
function roomFiles({key,genre,style}){
 if(key==='saloon')return ['studios/saloon.glb']
 if(key==='walkueren')return ['studios/walkueren.glb']
 if(key==='bastion')return []
 if(key==='archive')return ['Archiv.glb']
 if(Object.hasOwn(stages,key))return ['studios/'+key+'.png']
 if(!Object.hasOwn(rooms,key))fail('Unbekannte Bühne')
 const resolved=genre||style
 const styles=resolved&&resolved!=='auto'?[resolved]:Object.keys(genres).filter(id=>id!=='auto')
 return ['studios/'+key+'.webp','studios/'+key+'-craft.glb',...styles.map(id=>'studios/'+key+'-'+id+'.glb')]
}
function actorFile(key){
 if(Object.hasOwn(actors,key))return actors[key].file?actors[key].file+'.glb':null
 if(key==='onyx')return 'Seraph_Onyx.glb'
 if(key==='')return 'Varek.glb'
 if(key==='veyra'||key==='phoenix')return key==='veyra'?'Veyra.glb':'Phoenix.glb'
 if(cast[Number(key)])return 'cast/'+cast[Number(key)][1]+'.glb'
 return null
}
function builtinURL(name){
 return new URL(name.startsWith('cast/')?'../../characters/Articulated/'+name.slice(5):'./'+name,location.href).href
}
function type(name){
 return {glb:'model/gltf-binary',vrm:'model/gltf-binary',png:'image/png',jpeg:'image/jpeg',jpg:'image/jpeg',webp:'image/webp',wav:'audio/wav',mp3:'audio/mpeg'}[name.split('.').pop().toLowerCase()]||'application/octet-stream'
}
async function selfContained(blob){
 const head=new DataView(await blob.slice(0,20).arrayBuffer())
 if(head.byteLength!==20||head.getUint32(0,true)!==0x46546c67||head.getUint32(4,true)!==2||head.getUint32(8,true)!==blob.size||head.getUint32(16,true)!==0x4e4f534a)fail('Ungültiges GLB im Projekt')
 const length=head.getUint32(12,true)
 if(length>32*1024**2||length+20>blob.size)fail('Ungültiges GLB im Projekt')
 const json=JSON.parse(await blob.slice(20,length+20).text())
 for(const obj of [...(json.images||[]),...(json.buffers||[])])if(obj.uri&&!/^data:/i.test(obj.uri))fail('Eine eingebettete Figur verweist auf externe Daten.')
}

export function setupProjects(ctx){
 if(!window.studio?.project||!$('projectSlot'))return
 const {timeline,sets,ensemble}=ctx
 $('projectSlot').innerHTML='<button id="projectMenu" title="KRYTH-Projekt öffnen oder speichern"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 19V5a1 1 0 0 1 1-1h6l2 3h8a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/></svg><span>Projekt</span></button>'
 document.body.insertAdjacentHTML('beforeend','<style>'+
 '#projectMenu{gap:7px;padding:0 12px;white-space:nowrap}#projectMenu[data-dirty=true]::after{content:"";height:6px;width:6px;background:#d6b8ff;border-radius:50%}'+
 '@media(max-width:1300px){#projectMenu span{display:none}}'+
 '#projectDialog{width:min(510px,92vw);padding:21px;color:#f7f6fb;max-height:85vh;overflow-y:auto}#projectDialog h2{margin-bottom:14px}#projectDialog .projectButtons{display:flex;gap:6px;flex-wrap:wrap;margin:15px 0}#projectDialog button{font-size:13px;padding:0 12px;height:36px}#projectDialog #projectSave{background:#c9b5ff;color:#241e37}#projectDialog small{color:#c6c1d0;display:block;line-height:1.55}#projectMsg{font-size:13px;overflow-wrap:anywhere;min-height:20px;color:#8ee4c7;margin:12px 0}#projectHistory{max-height:230px;overflow:auto;display:grid;gap:5px;margin:9px 0}#projectHistory button{display:flex;gap:10px;height:auto;min-height:40px;padding:8px;align-items:center;text-align:left}#projectHistory span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#projectHistory small{white-space:nowrap}'+
 '</style><dialog id="projectDialog" aria-labelledby="projectHead"><h2 id="projectHead">KRYTH-Projekt<span class="grow"></span><button id="projectClose" aria-label="Schließen">×</button></h2><small>Audio, Analyse, Figuren, Bühnen und Bearbeitungen zusammen als .kryth speichern.</small><div class="projectButtons"><button id="projectOpen">Öffnen</button><button id="projectSave">Speichern</button><button id="projectAs">Speichern unter …</button></div><div role="status" id="projectMsg"></div><label><input id="projectAuto" type="checkbox" checked> Automatisch sichern</label><small>Behält die letzten 40 lokalen Versionen. Deine Projektdatei wird nur auf Klick gespeichert.</small><h3>Version wiederherstellen</h3><div id="projectHistory"></div></dialog>')
 const menu=$('projectMenu'),dialog=$('projectDialog'),msg=$('projectMsg')
 let currentId=null,projectName=null,busy=false,last='',audioKey=null,loadedAssets=new Map()
 const staged=new WeakMap()
 const notice=(value,err=false)=>{
  msg.style.color=err?'#ff9b99':'#8ee4c7'
  msg.textContent=value
  menu.title=value
 }
 const title=()=>projectName||'Neues Projekt'
 const autos=$('projectAuto')
 autos.checked=localStorage.getItem('kryth.project.auto')!=='off'
 autos.onchange=()=>localStorage.setItem('kryth.project.auto',autos.checked?'on':'off')
 const history=async()=>{
  const versions=await request('history')
  const container=$('projectHistory')
  container.replaceChildren()
  if(!versions.length)container.textContent='Noch keine Sicherungen'
  for(const item of versions){
   const b=document.createElement('button'),name=document.createElement('span'),when=document.createElement('small')
   name.textContent=item.title
   b.title=item.title
   when.textContent=(item.auto?'Auto · ':'')+new Date(item.saved).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'medium'})
   b.append(name,when)
   b.onclick=()=>run(()=>open('recover',{key:item.key}))
   container.append(b)
  }
 }
 async function run(fn,background=false){
  if(busy)return
  if(isRecording()||$('character').disabled){
   if(!background)notice('Bitte zuerst die Aufnahme oder den Figurenwechsel abschließen.',true)
   return
  }
  busy=true
  const buttons=[...dialog.querySelectorAll('button:not(#projectClose)')]
  buttons.forEach(b=>b.disabled=true)
  try{await fn()}
  catch(e){
   notice(e.message||'Projekt konnte nicht verarbeitet werden.',true)
   if(!background&&!dialog.open)dialog.showModal()
  }finally{busy=false;buttons.forEach(b=>b.disabled=false)}
 }
 async function upload(blob,role,name=blob.name){
  let hash=staged.get(blob)
  if(!hash){
   const id=await request('start',{size:blob.size})
   try{
    for(let i=0;i<blob.size;i+=chunkSize){
     const bytes=new Uint8Array(await blob.slice(i,i+chunkSize).arrayBuffer())
     hash=await request('append',{id,bytes})
    }
    staged.set(blob,hash)
   }catch(e){await request('abort',{id});throw e}
  }
  return {role,name,hash,size:blob.size,modified:blob.lastModified||0}
 }
 async function download(entry){
  const data=[]
  for(let offset=0;offset<entry.size;offset+=chunkSize){
   const bytes=await request('read',{hash:entry.hash,offset})
   if(bytes.byteLength!==Math.min(chunkSize,entry.size-offset))fail('Unvollständige Projektressource')
   data.push(bytes)
  }
  const blob=new File(data,entry.name,{type:type(entry.name),lastModified:entry.modified||0})
  if(await fingerprint(blob)!==entry.hash)fail('Projektressource beschädigt')
  staged.set(blob,entry.hash)
  return blob
 }
 function snapshot(){
  const {clips,audio,time,open}=timeline.snapshot()
  const actor=$('character').value
  const state={actor,creator:design(actor),room:sets.snapshot(),camera:ctx.camera(),clips,controls:controls(),time,editor:open,
   extra:ctx.snapshot?.()??{},ensemble:ensemble?.snapshot?.()??null,necklaces:jewelrySnapshot()}
  const files=ensemble?.assets?.()||[]
  const media=usingWav()?audio:null
  const key=media&&JSON.stringify([media.name,media.size,media.lastModified])
  const sig=JSON.stringify([{...state,time:0},key,files.map(f=>[f.name,f.size,f.lastModified]),media&&!$('play').disabled])
  return {state,files,media,key,sig}
 }
 async function save(kind){
  const {state,files,media,key,sig}=snapshot()
  const jewelry=state.necklaces.map(({id,name})=>[jewelryFile(id),name])
  if(kind==='auto'&&sig===last)return
  const assets=[],names=new Set([actorFile(state.actor),...roomFiles(state.room)])
  if(state.actor==='western'&&state.room.key==='saloon'){
   for(const name of ['saloon-EastGirl','Veyra','saloon-thai','saloon-business','CivilianGirl','saloon-orange'])names.add(name+'.glb')
  }
  for(const room of ctx.rooms?.()||[])for(const n of roomFiles(room))names.add(n)
  for(const n of ensemble?.builtinAssets?.()||[])names.add(n)
  if(state.clips.some(c=>/^(allein|ballad-)/.test(c.id)))names.add('thai.glb')
  if(state.extra.settings?.Story||state.extra.tracks?.story?.length){names.add('EastGirl.glb');names.add('orange.glb')}
  notice('Projekt wird gesichert …')
  for(const name of names)if(name)assets.push(loadedAssets.get(name)?.entry||await request('builtin',{name}))
  for(const f of files)assets.push(await upload(f,'import'))
  for(const [file,name] of jewelry)assets.push(await upload(file,'import',name))
  for(const id of clipKeys(state.clips))assets.push(await upload(await motionFile(id),'motion'))
  if(media){
   const audio=await upload(media,'audio')
   assets.push(audio)
   if(['auto','vocals'].includes(state.controls.wavMode)){
    const cached=await studio.wavCache(state.controls.wavMode+'-'+audio.hash)
    if(cached)assets.push(await upload(new Blob([JSON.stringify(cached)]),'analysis','v3.json'))
   }
  }
  const fork=audioKey!==key
  const name=!fork&&projectName?basename(projectName):media?basename(media.name):$('character').selectedOptions[0].text
  const saved=await request('save',{kind,fork,project:{version:1,id:currentId,title:name,state,files:assets}})
  if(!saved){notice('Speichern abgebrochen');return}
  currentId=saved.id;audioKey=key;projectName=saved.name
  last=sig;menu.dataset.dirty='false'
  notice((kind==='auto'?'Automatisch gesichert · ':'Gespeichert · ')+(projectName||name))
  if(dialog.open)await history()
 }
 function mapAssets(assets){
  const urls=new Map([...assets].map(([n,a])=>[builtinURL(n),a.url]))
  T.DefaultLoadingManager.setURLModifier(url=>urls.get(new URL(url,location.href).href)||url)
 }
 function release(assets){for(const item of assets.values())URL.revokeObjectURL(item.url)}
 async function open(method,arg){
  if(last&&snapshot().sig!==last)await save('auto')
  const s=await request(method,arg)
  if(!s)return
  const data=s.state
  notice('Projekt wird geladen …')
  if(creatorId(data.actor))register(data.actor,data.creator)
  const clips=timeline.validate(data.clips,data.actor==='onyx')
  if(![...$('character').options].some(o=>o.value===data.actor)||!Object.hasOwn(rooms,data.room.key)||!Object.hasOwn(genres,data.room.style))fail('Figur oder Bühne nicht verfügbar')
  const camera=data.camera
  if(!camera||![0,1,2].includes(camera.cam)||![camera.zoom,camera.yaw,camera.tilt].every(Number.isFinite)||camera.zoom<=0||camera.zoom>100)fail('Ungültige Kamera')
  const assets=new Map(),files=[],motions=new Map()
  let audio,analysis,priorMotions,commitJewelry
  try{
   for(const f of s.files){
    const blob=await download(f)
    if(f.role==='builtin'){
     if(f.name.endsWith('.glb'))await selfContained(blob)
     assets.set(f.name,{entry:f,url:URL.createObjectURL(blob)})
    }else if(f.role==='audio')audio=blob
    else if(f.role==='analysis')analysis=JSON.parse(await blob.text())
    else if(f.role==='motion')await readMotion(blob,motions)
    else files.push(blob)
   }
   commitJewelry=await prepareNecklaces(data.necklaces,files)
   if(audio&&analysis&&['auto','vocals'].includes(data.controls?.wavMode)){
    const cacheKey=data.controls.wavMode+'-'+staged.get(audio)
    if(!await studio.wavCache(cacheKey))await studio.wavCache(cacheKey,analysis)
   }
   mapAssets(assets)
   priorMotions=installMotions(motions)
   file.pause()
   if($('character').value!==data.actor)await ctx.changeCharacter(data.actor)
   if($('character').value!==data.actor)fail('Figur konnte nicht geladen werden.')
   await sets.choose(data.room.key,data.room.style,actorKey(data.actor),false)
   applyControls(data.controls)
   if(audio)loadWav(audio)
   else $('mic').click()
   await ensemble?.restore?.(data.ensemble,files)
   await ctx.restore?.(data.extra||{})
   if(audio&&file.readyState<1)await new Promise((resolve,reject)=>{
    const done=()=>{clearTimeout(timer);file.removeEventListener('loadedmetadata',good);file.removeEventListener('error',bad)}
    const good=()=>{done();resolve()},bad=()=>{done();reject(Error('Audio konnte nicht geladen werden'))}
    const timer=setTimeout(bad,30000)
    file.addEventListener('loadedmetadata',good);file.addEventListener('error',bad)
   })
   await timeline.apply(clips,data.time,!!data.editor)
   ctx.setCamera(camera)
   projectName=await request('accept')
   commitJewelry(true);commitJewelry=null
   release(loadedAssets);loadedAssets=assets
   currentId=s.id
   const snap=snapshot()
   audioKey=snap.key;last=snap.sig
   menu.dataset.dirty='false'
   notice('Geöffnet · '+(projectName||s.title))
   dialog.close()
  }catch(e){commitJewelry?.(false);if(priorMotions)installMotions(priorMotions);mapAssets(loadedAssets);release(assets);throw e}
 }
 $('projectOpen').onclick=()=>run(()=>open('open'))
 $('projectSave').onclick=()=>run(()=>save('save'))
 $('projectAs').onclick=()=>run(()=>save('as'))
 $('projectClose').onclick=()=>dialog.close()
 menu.onclick=()=>{
  dialog.showModal()
  if(!busy)run(async()=>{notice(title());await history()})
 }
 document.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||e.altKey||!['KeyS','KeyO'].includes(e.code))return
  e.preventDefault();e.stopImmediatePropagation()
  if(e.code==='KeyO')run(()=>open('open'))
  else run(()=>save(e.shiftKey?'as':'save'))
 },true)
 last=snapshot().sig
 let dirtySince=0
 setInterval(()=>{
  if(busy||isRecording()||$('character').disabled)return
  const snap=snapshot(),dirty=snap.sig!==last
  menu.dataset.dirty=String(dirty)
  if(!dirty){dirtySince=0;return}
  if(!dirtySince)dirtySince=Date.now()
  if(autos.checked&&Date.now()-dirtySince>=10000){
   dirtySince=0
   run(()=>save('auto'),true)
  }
 },2500)
 return {save,open,history}
}
import {jewelrySnapshot,jewelryFile,prepareNecklaces} from './necklace.js'
