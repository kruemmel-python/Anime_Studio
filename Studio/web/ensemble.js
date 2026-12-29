import * as T from 'three'
import {civilianFeatures} from './civilian.js'
import {loadRig,prepareRig,recoverTextures} from './rig-import.js'
import {player,profiles} from './ensemble-player.js'
import {classifyVoices,assignVoice,voiceTake} from './ensemble-voice.mjs'
import {concert} from './ensemble-stage.js'
import {vocalFrame} from './vocals.js'
import {file,usingWav} from './sound.js'

const cast={orange:['Girl in Orange','orange'],east:['East Girl','EastGirl'],civil:['Civilian Girl','CivilianGirl'],thai:['Thailand Girl','thai'],female:['Female 3D','female3d'],business:['Business Girl','business']}
cast.western=['Western · Banditin','western']
const roles={
 guitar:['Gitarre','orange',-1.87,-.74,.22],
 bass:['Bass','east',1.87,-.74,-.22],
 drums:['Schlagzeug','civil',0,-1.97,.055],
 keys:['Piano','civil',1.125,-1.51,-.14],
 choir:['Backgroundgesang','east',-1.16,-1.51,.23]
}
const defaults=()=>({lead:'original',partner:'none',voice:'auto',swap:false,profile:'natural',profile2:'natural',turn:false,band:{},audience:true,stems:[],models:[]})
const options=entries=>Object.entries(entries).map(([id,[label]])=>'<option value="'+id+'">'+label+'</option>').join('')
const dialogHTML=`
 <form method="dialog"><div class="ens-head"><h2>Besetzung</h2><button aria-label="Schließen" value="cancel">×</button></div>
 <div class="ens-line"><label>Hauptfigur<select name="lead"><option value="original">Aktuelle Figur</option><option value="custom">Eigenes Modell</option></select></label>
 <label>Zweite Stimme<select name="partner"><option value="none">Kein Duett</option>${options(cast)}<option value="custom">Eigenes Modell</option></select></label></div>
 <div class="ens-line"><label>Bewegung des Imports<select name="profile">${options(profiles)}</select></label><label>Bewegung der zweiten Stimme<select name="profile2">${options(profiles)}</select></label></div>
 <details><summary>Figur automatisch riggen</summary>
 <p>GLB, FBX mit Mesh oder VRM. Bei externen Texturen alle Dateien gemeinsam wählen. Ungeriggte Modelle benötigen eine aufrechte A- oder T-Pose. Fehlende Gesichtsformen werden angenähert.</p>
 <label>Modell und Texturen<input type="file" name="modelFiles" accept=".glb,.fbx,.vrm,.bin,.png,.jpg,.jpeg,.webp" multiple></label>
 <label class="ens-tick"><input type="checkbox" name="turn">Modell um 180° drehen</label>
 <div class="ens-note" data-files></div>
 </details>
 <details><summary>Stimmen zuordnen</summary>
 <div class="ens-line"><label>Verteilung<select name="voice"><option value="auto">Automatisch · Schätzung</option><option value="both">Gemeinsam</option><option value="first">Nur Hauptfigur</option><option value="second">Nur zweite Stimme</option><option value="takes">Zwei Einzelspuren</option></select></label>
 <label class="ens-tick"><input type="checkbox" name="swap">Stimmen tauschen</label></div>
 <p>Die Automatik schätzt die Klangfarbe abschnittsweise. Für gleichzeitigen Gesang zwei zeitgleiche Gesangsspuren vom Songanfang laden. Der Originalmix bleibt hörbar.</p>
 <div class="ens-line"><label>Stimme 1<input type="file" name="firstTrack" accept=".wav,.mp3,audio/wav,audio/mpeg"></label><label>Stimme 2<input type="file" name="secondTrack" accept=".wav,.mp3,audio/wav,audio/mpeg"></label></div>
 <div class="ens-note" data-tracks></div>
 </details>
 <details><summary>Virtuelle Band</summary><div class="ens-grid">
 ${Object.entries(roles).map(([id,[name]])=>'<label class="ens-tick"><input name="'+id+'" type="checkbox">'+name+'</label>').join('')}
 <label class="ens-tick"><input type="checkbox" name="audience">Publikum</label></div>
 <p>Die Band spielt rhythmisch zum geladenen Audio. Die Spielbewegungen sind eine Interpretation. Es wird keine neue Tonspur erzeugt.</p>
 </details>
 <output aria-live="polite"></output>
 <div class="ens-actions"><button type="button" data-clear>Zurücksetzen</button><button type="button" data-go>Besetzung übernehmen</button></div>
 </form>`
const css=`
#ensembleSetup{width:min(590px,94vw);max-height:91vh;overflow:auto;background:#1a1b22;color:#f8f6ff;padding:22px;border:1px solid #474554;border-radius:20px;box-shadow:0 20px 70px #08080bd6}
#ensembleSetup::backdrop{background:#08080caf}
#ensembleSetup .ens-head,#ensembleSetup .ens-actions{display:flex;align-items:center;justify-content:space-between;gap:12px}
#ensembleSetup h2{margin:0;font-size:21px}
#ensembleSetup .ens-line,#ensembleSetup .ens-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;margin:12px 0}
#ensembleSetup label{display:grid;gap:5px;font-size:13px;align-items:center;min-width:0}
#ensembleSetup label.ens-tick{display:flex;gap:6px;align-items:center}
#ensembleSetup select,#ensembleSetup input[type=file]{min-width:0;max-width:100%;width:100%;border:1px solid #484853;color:#edeaf6;background:#23242d;border-radius:8px;font-size:13px;padding:8px;height:auto}
#ensembleSetup input[type=checkbox]{appearance:auto;display:inline-block;width:17px;height:17px;accent-color:#c3abfa}
#ensembleSetup button{padding:9px 14px;border:1px solid #494950;background:#292932;color:#fafaff;border-radius:10px;font-size:13px;cursor:pointer}
#ensembleSetup details{padding:13px 0;border-top:1px solid #33333e}
#ensembleSetup summary{cursor:pointer;font-size:14px;color:#d4beff;font-weight:650}
#ensembleSetup p,#ensembleSetup .ens-note{font-size:12px;color:#b9bbcc;line-height:1.55;overflow-wrap:anywhere}
#ensembleSetup output{display:block;color:#89e1cb;white-space:pre-line;font-size:13px;line-height:1.5;margin:10px 0 16px}
#ensembleSetup [data-go]{background:#c9b5ff;color:#211733;font-weight:650}
#ensembleSetup [disabled]{opacity:.5;pointer-events:none}
`

export function createEnsemble({world,anchor,camera,loader}){
 let config=defaults(),modelFiles=[],voiceFiles=[],takes=[],list=[],rack=null,lead=null,partner=null,stage=null
 let speaking='first',soundSource='',plan=[],ready=false,raw=null,second=null,gain=1,undo=null,panel,button,revision=0
 const centers=new WeakMap()
 const profileKey=f=>'kryth-ensemble-profile:'+f.name+':'+f.size
 function clear(){
  for(const entry of list)entry.p.dispose()
  if(rack){
   rack.removeFromParent()
   rack.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();m.dispose?.()}})
  }
  lead=partner=rack=stage=null;list=[]
 }
 function resetFrame(){
  if(undo){undo();undo=null}
 }
 function report(){
  const labels=[]
  for(const item of list)if(item.custom){
   const s=item.p.stats
   labels.push((s.auto?'Automatisch gewichtet':'Vorhandenes Rig')+' · '+s.bones+' Gelenke · '+s.native+' vorhandene und '+s.generated+' angenäherte Gesichtsformen · '+s.colliders+' Kollisionskörper · '+s.hair+' Haar- und '+s.cloth+' Stoffgruppen')
  }
  if(partner&&config.voice==='auto')labels.push(plan.length?plan.length+' Stimmabschnitte geschätzt.':'Bei unklarer Zuordnung singt die Hauptfigur. Für ein sicheres Duett Einzelspuren wählen.')
  return labels.join('\n')||'Besetzung bereit.'
 }
 async function build(next,models,voices){
  if(next.lead==='custom'&&next.partner==='custom')throw Error('Das eigene Modell bitte nur einer Rolle zuweisen.')
  if((next.lead==='custom'||next.partner==='custom')&&!models.length)throw Error('Unter „Figur automatisch riggen“ ein Modell auswählen.')
  if(next.voice==='takes'&&next.partner!=='none'&&(!voices[0]||!voices[1]))throw Error('Beide Einzelspuren auswählen.')
  const r=++revision,entries=[],group=new T.Group()
  async function add(id,role){
   const custom=id==='custom'
   let rig
   if(custom)rig=await loadRig(models,{turn:next.turn||undefined})
   else{
    if(!Object.hasOwn(cast,id))throw Error('Unbekannte Figur')
    const doc=await loader.loadAsync('./'+cast[id][1]+'.glb')
    await recoverTextures(doc)
    if(id==='civil')civilianFeatures(doc.scene)
    doc.scene.traverse(m=>{
     if(!m.isMesh)return
     if(id==='thai'){m.material=m.material.clone();m.material.transparent=false;m.material.depthWrite=true;m.material.alphaTest=/hair/i.test(m.name)?.4:0}
     if(/glasses|cornea/i.test(m.name+' '+m.material.name))m.visible=false
     if(/hair|eyelash/i.test(m.material.name)){m.material.transparent=false;m.material.alphaTest=.35;m.material.side=T.DoubleSide}
    })
    rig=prepareRig(doc.scene,doc.parser)
   }
   const p=player(rig,role==='lead'||role==='partner'?'singer':role)
   entries.push({id,role,p,custom})
   group.add(p.root)
  }
  let sources=[]
  try{
   if(next.lead==='custom')await add('custom','lead')
   if(next.partner!=='none')await add(next.partner,'partner')
   for(const [role,[,id]] of Object.entries(roles))if(next.band?.[role])await add(id,role)
   if(next.voice==='takes'&&next.partner!=='none')sources=await Promise.all(voices.map(voiceTake))
   if(r!==revision)throw Error('Besetzung geändert.')
  }catch(e){for(const x of entries)x.p.dispose();throw e}
  resetFrame();clear()
  list=entries;rack=group;config=next;modelFiles=models;voiceFiles=voices;takes=sources
  lead=entries.find(x=>x.role==='lead')?.p.root||null
  partner=entries.find(x=>x.role==='partner')?.p.root||null
  if(entries.some(e=>roles[e.role]))stage=concert(rack,config.band)
  if(list.length)world.add(rack)
  ready=false
  if(button)button.textContent=list.length?'Besetzung · '+(list.length+(lead?0:1)):'Figuren, Duett & Band'
 }
 function mount(slot){
  if(!slot||button)return
  const style=document.createElement('style');style.textContent=css;document.head.append(style)
  button=document.createElement('button');button.type='button';button.textContent='Figuren, Duett & Band';slot.append(button)
  panel=document.createElement('dialog');panel.id='ensembleSetup';panel.innerHTML=dialogHTML
  document.body.append(panel)
  const form=panel.querySelector('form'),f=form.elements
  const go=panel.querySelector('[data-go]'),clearBtn=panel.querySelector('[data-clear]'),status=panel.querySelector('output')
  function show(){
   form.reset()
   for(const k of ['lead','partner','profile','profile2','voice'])f[k].value=config[k]
   for(const k of ['audience','turn','swap'])f[k].checked=config[k]
   for(const k in roles)f[k].checked=!!config.band[k]
   panel.querySelector('[data-files]').textContent=modelFiles.map(v=>v.name).join(' · ')
   panel.querySelector('[data-tracks]').textContent=voiceFiles.map(v=>v.name).join(' · ')
   status.textContent=report()
  }
  button.onclick=()=>{show();panel.showModal()}
  f.modelFiles.onchange=()=>{
   const model=Array.from(f.modelFiles.files).find(v=>/\.(glb|fbx|vrm)$/i.test(v.name))
   if(!model)return
   if(f.partner.value!=='custom')f.lead.value='custom'
   const saved=localStorage.getItem(profileKey(model))
   if(saved&&Object.hasOwn(profiles,saved))f[f.lead.value==='custom'?'profile':'profile2'].value=saved
  }
  f.firstTrack.onchange=f.secondTrack.onchange=()=>{f.voice.value='takes'}
  clearBtn.onclick=async()=>{await build(defaults(),[],[]);show();status.textContent='Zur ursprünglichen Besetzung zurückgekehrt.'}
  go.onclick=async()=>{
   const next=defaults()
   for(const k of ['lead','partner','profile','profile2','voice'])next[k]=f[k].value
   for(const k of ['audience','turn','swap'])next[k]=f[k].checked
   for(const k in roles)next.band[k]=f[k].checked
   const models=next.lead==='custom'||next.partner==='custom'?(f.modelFiles.files.length?Array.from(f.modelFiles.files):modelFiles):[]
   const voices=next.voice==='takes'&&next.partner!=='none'?[f.firstTrack.files[0]||voiceFiles[0],f.secondTrack.files[0]||voiceFiles[1]]:[]
   go.disabled=clearBtn.disabled=true;status.textContent='Figuren und Bewegungen vorbereiten …'
   try{
    await build(next,models,voices)
    const model=models.find(v=>/\.(glb|fbx|vrm)$/i.test(v.name))
    if(model)localStorage.setItem(profileKey(model),next.lead==='custom'?next.profile:next.profile2)
    show();status.textContent=report()
    document.dispatchEvent(new CustomEvent('kryth-ensemble-change'))
    if(!model)panel.close()
   }catch(e){status.textContent='Besetzung unverändert. '+e.message}
   finally{go.disabled=clearBtn.disabled=false}
  }
 }
 function route(signal,t,voice='auto',chorus=false){
  speaking='first';gain=1;raw=signal;second=signal
  if(!partner)return
  raw={...signal}
  const choice=voice==='auto'?config.voice:voice
  if(choice==='auto'&&usingWav()&&Number.isFinite(file.duration)&&(!ready||file.src!==soundSource)&&vocalFrame(0)){
   plan=classifyVoices(file.duration,vocalFrame);ready=true;soundSource=file.src
  }
  if(choice==='takes'&&takes.length===2){
   const leadTake=takes[config.swap?1:0](t),other=takes[config.swap?0:1](t)
   Object.assign(signal,leadTake,{vocalOnly:true});raw=signal
   second={...raw,...other,vocalOnly:true}
   speaking=leadTake.level>.05&&other.level>.05?'both':other.level>leadTake.level?'second':'first'
   gain=leadTake;return
  }
  const who=chorus&&choice==='auto'?'both':assignVoice(ready&&file.src===soundSource?plan:[],t,choice,config.swap)
  speaking=who
  gain=who==='second'?0:1
  if(!gain)Object.assign(signal,{visemes:{},level:0,laugh:0,vocalOnly:true})
  second=who==='first'?{...raw,visemes:{},level:0,laugh:0,vocalOnly:true}:raw
 }
 function scaleVocal(v){
  if(!partner)return v
  if(typeof gain==='object')return gain
  return gain?v:{energy:0,bands:[],rms:0}
 }
 function update({scene=world,camera:cam=camera,actor=anchor,signal,t,dt,mode,keepCamera=false,wind=0}){
  resetFrame()
  if(!list.length||!actor||!cam||!scene)return
  if(rack.parent!==scene)scene.add(rack)
  rack.visible=true
  const base=actor.getWorldPosition(new T.Vector3())
  base.y=0
  const visible=actor.visible,position=actor.position.clone(),orientation=actor.quaternion.clone()
  const cp=cam.position.clone(),cq=cam.quaternion.clone()
  undo=()=>{
   actor.visible=visible;actor.position.copy(position);actor.quaternion.copy(orientation)
   if(!keepCamera){cam.position.copy(cp);cam.quaternion.copy(cq)}
  }
  const beat=Number.isFinite(signal.beat)?signal.beat:t*1.76
  if(lead)actor.visible=false
  if(partner&&!lead){
   actor.rotateY(.115+.07*Math.sin(.82*t))
   // Retargeted walk clips can translate both the root and the pelvis.
   // Keep the lead inside a separate lane while allowing local sway.
   if(!centers.has(actor)){
    let center
    actor.traverse(n=>{if(n.isBone&&/^(mixamorig:?)?(hips|pelvis)$/i.test(n.name))center=n})
    centers.set(actor,center||actor)
   }
   const pelvis=centers.get(actor).getWorldPosition(new T.Vector3())
   const destination=base.clone()
   destination.x+=-.63+.19*Math.tanh((pelvis.x-base.x)/.25)
   destination.y=pelvis.y
   destination.z+=.24*Math.tanh((pelvis.z-base.z)/.31)
   if(actor.parent){actor.parent.worldToLocal(destination);actor.parent.worldToLocal(pelvis)}
   actor.position.add(destination.sub(pelvis))
  }
  const feel=.55+.4*Math.sin(t*.84)
  for(const e of list){
   const {role,p}=e,layout=roles[role],isLead=role==='lead'
   const x=layout?layout[2]:partner?(isLead?-.63:.63):0
   p.root.position.copy(base);p.root.position.x+=x
   p.root.position.z+=layout?layout[3]:0
   p.root.position.y=role==='drums'?.42:role==='keys'||role==='choir'?.24:0
   p.root.rotation.y=layout?layout[4]:partner?(isLead?.15:-.15):0
   p.root.scale.setScalar(layout?.91:1)
   const source=isLead?signal:role==='partner'?second||signal:raw||signal
   const singing=!layout||role==='choir'
   const member=singing?source:{...source,visemes:{},level:0,channels:null}
   const activity=singing?Math.max(.15,Math.min(1,(member.level||0)*2.1)):1
   const look=layout?0:partner?(isLead?1:-1)*feel*(1-.64*activity):0
   p.update({signal:member,t,dt,mode,look,activity,wind,profile:isLead?config.profile:role==='partner'?config.profile2:'natural'})
  }
  stage?.(beat,config.audience)
  if(!keepCamera){
   const h=stage?1.01:partner?1.03:1.17,target=new T.Vector3(base.x,h,base.z-(stage?.39:0))
   const v=cam.position.clone().sub(target)
   const minWidth=stage?5.87:partner?2.12:1.39
   const distance=Math.max(stage?4.89:partner?3.68:2.51,minWidth/(2*cam.aspect*Math.tan(cam.fov*Math.PI/360)))
   v.y=Math.min(.35,Math.max(-.12,v.y));v.setLength(Math.max(v.length(),distance))
   cam.position.copy(target).add(v);cam.lookAt(target)
  }
 }
 return {
  mount,route,scaleVocal,update,resetFrame,
  scaleHarmony(factor){
   if(!partner||!second||second===gain)return
   second={...second,level:second.level*factor,visemes:Object.fromEntries(Object.entries(second.visemes||{}).map(([id,v])=>[id,v*factor]))}
  },
  get speaking(){return speaking},get partner(){return partner},get lead(){return lead},get band(){return !!stage},
  snapshot(){return {...config,band:{...config.band},models:modelFiles.map(f=>f.name),stems:voiceFiles.map(f=>f.name)}},
  assets(){return [...modelFiles,...voiceFiles]},
  builtinAssets(){return [...new Set(list.filter(e=>!e.custom).map(e=>cast[e.id][1]+'.glb'))]},
  async restore(data,files=[]){
   const next={...defaults(),...data,band:{...data?.band}}
   for(const name of ['profile','profile2'])if(!Object.hasOwn(profiles,next[name]))next[name]='natural'
   const resolve=name=>{
    const f=files.find(v=>v.name===name)
    if(!f)throw Error('Projektdatei fehlt · '+name)
    return f
   }
   await build(next,next.models.map(resolve),next.stems.map(resolve))
  },
  dispose(){resetFrame();clear();button?.remove();panel?.remove()}
 }
}
