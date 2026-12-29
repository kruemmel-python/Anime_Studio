import {saloonPlayer} from './saloon-player.js'
import {choruses} from './stand.js'
import {musicBeat} from './vocals.js'
import {songName} from './village.js'
import {onyx} from './onyx.js'
import {createFilm} from './film.js'
import {usingWav,file} from './sound.js'
import {setupProjects} from './project.js'
import {createSequence} from './sequence.js'
import {motionBank} from './motion-bank.js'
import {regionalFace} from './regions.js'
import {testHead,actors} from './arkit.js'
import {rigUpperBody} from './upper-body.js'
import {prepareStage,stageControls} from './performance.js'
import {setupRooms,roomShadows} from './rooms.js'
import {selectProfile} from './calibration.js'
import {initLibrary,design} from './creator/model.js'
import {installCreator} from './creator/editor.js'
import {cast,loadGuest} from './cast.js'
import {bindNeck} from './neck.js'
import {cameraBody,setHead,trackedPose,lateralOffset,cameraSetup,driveFace,restoreHead,cameraTest,scenarioTest} from './camera.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frameReady,setupAudio,audioState,loadWav,isRecording} from './sound.js'
const $=id=>document.getElementById(id)
const buttons=[['Idle','Ruhe','wind','Esc'],['Laugh','Lachen','laugh','L'],['Emote','Warnen','hand','G'],['Investigate','Analysieren','scan-line','I'],['Turn','Drehen','rotate-cw','T'],['SpeechDemo','Sprechprobe','speech','P']]
const stageModes=['Sing','Groove','Waltz','Ribbon','Breakdance']
buttons.push(['Sing','Singen','mic-vocal','V'],['Groove','Groove','audio-lines','J'],['Waltz','Walzer','music-2','U'],['Ribbon','Clip-Tanz','sparkles','O'],['Breakdance','Breakdance','footprints','H'])
const names={Walk:'Gehen',Run:'Laufen',Jump:'Sprung'}
for(const [id,title,icon,key] of buttons){
 names[id]=title
 const b=document.createElement('button');b.dataset.act=id;if(stageModes.includes(id))b.classList.add('veyraAction')
 b.innerHTML='<i data-lucide="'+icon+'"></i>'+title+'<kbd>'+key+'</kbd>'
 $('tiles').append(b)
}
lucide.createIcons()
$('help').onclick=()=>$('guide').showModal();$('close').onclick=()=>$('guide').close()
const stage=$('view')
$('full').onclick=()=>stage.classList.toggle('big')
let test=false
async function start(){
 test=(await studio.status()).test
 const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:false})
 renderer.setPixelRatio(1)
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05
 const canvas=renderer.domElement;stage.append(canvas)
 const world=new T.Scene(),camera=new T.PerspectiveCamera(33,1,.02,205)
 world.background=new T.Color(0x0b1626)
 const loader=new GLTFLoader()
 const [figure,room]=await Promise.all(['Varek','Archiv'].map(n=>loader.loadAsync('./'+n+'.glb')))
 const anchor=new T.Group();anchor.add(figure.scene);world.add(room.scene,anchor)
 const sets=setupRooms(world,loader,room.scene,renderer)
 const western=saloonPlayer(loader)

 // The closed GLB eyelids leave a narrow strip of retina. Shade it as the lid seam.
 const lids={value:new T.Vector2()}
 function eyelidMaterial(material){
  material.onBeforeCompile=shader=>{
   shader.uniforms.lids=lids
   shader.vertexShader='uniform vec2 lids; varying float lid;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n lid = position.x > 0.0 ? lids.x : lids.y;')
   shader.fragmentShader='varying float lid;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    float shut=smoothstep(0.78,0.98,lid);
    totalEmissiveRadiance*=1.0-shut;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.009,0.016,0.025),shut);
   `)
  }
 }
 world.add(new T.HemisphereLight(0xd8eaff,0x6977be,1.08))
 function sun(c,x,y,z,intensity){const l=new T.DirectionalLight(c,intensity);l.position.set(x,y,z);world.add(l)}
 sun(0xffead5,2,4,4,2.1);sun(0x87bdff,-4,1,2,1.1);sun(0x86ebff,-1,2,-3,3.8)
 const light=new T.PointLight(0xd3c0ff,1.5,3);light.position.set(1,2,.75);world.add(light)
 roomShadows(renderer,world)
 function prepareHost(figure,secondary,id='varek'){
  const faces=[],nal=[]
 figure.scene.traverse(o=>{
  if(!o.isMesh)return
  o.frustumCulled=false
  if(o.morphTargetDictionary?.nasalFlare!==undefined)faces.push(o)
  const m=o.material
  if('transmission' in m)m.transmission=0
  if(m.name==='Facettenretina')eyelidMaterial(m)
  if(m.name==='Nal')nal.push(m)
 })
 if(!faces.length)throw Error('Mimikkontrollen fehlen')

 const mixer=new T.AnimationMixer(figure.scene),actions={},morph={}
 for(const clip of figure.animations){
  let id=clip.name.replace(/^(Varek|Veyra|Phoenix)_/,'')
  const facial=clip.tracks.find(t=>t.name.endsWith('morphTargetInfluences'))
  if(facial)morph[id]=facial.createInterpolant()
  clip.tracks=clip.tracks.filter(t=>!t.name.endsWith('morphTargetInfluences')&&!/^Krythar\.(position|quaternion)$/.test(t.name))
  if(clip.tracks.length)actions[id]=mixer.clipAction(clip)
 }
  const stageRig=prepareStage(figure.scene,actions,mixer,id)
  const mic=stageRig.mic
  if(mic)mic.visible=false
  const head=figure.scene.getObjectByName('head')
  const origin=head.position.clone()
  const neck=secondary?{head,reset(){head.position.copy(origin)},pose(){}}:bindNeck(figure.scene)
  return {...stageRig,bank:motionBank(figure.scene,id),regions:regionalFace(faces,id==='phoenix'),upper:rigUpperBody(figure.scene),model:figure.scene,faces,nal,mixer,morph,actions,neck,mic}
 }
 const controls=stageControls(()=>{
  if((!guest||guest.singer)&&['Sing','Groove'].includes(mode))swap(mode,true)
 })
 const mainHost=prepareHost(figure,false)
 const performers=new Map()
 let host=mainHost
 controls.bind(host)
 let {faces,nal,mixer,morph,actions,neck,mic}=host
 const lookup=faces[0].morphTargetDictionary
 console.log('Szene',faces.length,Object.keys(actions).join(','),Object.keys(morph).join(','))
 let yaw=.08,tilt=.03,zoom=1,cam=1,dist=1.65,target=1.69,heading=0,mode='',next='',remaining=0,old,clock=0,started=0,camShift=0
 const down=new Set(),soft=new Float32Array(22),weights=new Float32Array(22)
 const eyes=['L','R'].map(side=>({blink:lookup['blink.'+side],squint:lookup['squint.'+side],until:0}))
 const mix=(a,b,k)=>a+(b-a)*k
 let guest=null,side=0
 let walkueren=false
 const tools=$('concertTools')
 let lastRanges,jumps=[]
 function showJumps(ranges){
  if(lastRanges===ranges)return
  lastRanges=ranges
  for(const b of jumps)b.remove()
  jumps=ranges.map(([time],i)=>{
  const button=document.createElement('button')
  button.textContent='Refrain '+(i+1)+' · '+Math.floor(time/60)+':'+String(Math.floor(time%60)).padStart(2,'0')
  button.title='Zwei Sekunden vor den Refrain springen'
  button.onclick=()=>{
   $('seek').value=time-2
   $('seek').dispatchEvent(new Event('input'))
   button.blur()
  }
  tools.insertBefore(button,$('leaveVillage'))
  return button
  })
 }
 $('leaveVillage').onclick=()=>sets.choose('bastion','auto','onyx',true).catch(console.error)
 file.addEventListener('song',e=>{
  walkueren=songName(e.detail?.name)
  if(walkueren&&guest?.bank?.onyx)sets.choose('walkueren','auto','onyx',false).catch(console.error)
 })
 const picker=$('character'),message=$('castStatus')
 for(const [index,[name]] of cast.entries())picker.add(new Option(name,String(index)))
 picker.add(new Option('Veyra','veyra'))
 picker.add(new Option('Phoenix','phoenix'))
 picker.add(new Option('Seraph Onyx','onyx'))
 for(const [id,actor] of Object.entries(actors))picker.add(new Option(actor.name,id))
 async function changeCharacter(value){
  if(picker.disabled)return
  picker.disabled=true;message.hidden=false
  message.textContent='Figur wird geladen …'
  try{
   const role=value==='veyra'?'Veyra':value==='phoenix'?'Phoenix':null
   const female=!!role
   if(female&&!performers.has(value))performers.set(value,prepareHost(await loader.loadAsync('./'+role+'.glb'),true,value))
   if(guest?.actorId===value){message.hidden=true;return}
   const nextGuest=value==='onyx'?await onyx(loader):(design(value)||Object.hasOwn(actors,value))?await testHead(loader,value,design(value)):female||value===''?null:await loadGuest(loader,cast[Number(value)])
   const selected=female?performers.get(value):mainHost
   if(selected!==host){
    host.upper.clear();neck.reset();restoreHead();mixer.stopAllAction()
    anchor.remove(host.model)
    host=selected
    host.flow?.reset()
    ;({faces,nal,mixer,morph,actions,neck,mic}=host)
    anchor.add(host.model)
    setHead(neck.head)
    mode='';old=null
   }
   document.body.classList.toggle('veyra',female)
   if(guest){world.remove(guest.scene);guest.dispose()}
   guest=nextGuest
   document.body.classList.toggle("onyx",value==="onyx")
   guest?.mount?.()
   document.body.classList.toggle('arkit',!!guest?.arkit)
   $('guestHelp').firstChild.textContent=guest?.arkit?'ARKit · 52 Gesichtsformen':'Nur Kopf und Gesicht · Körper bleibt in Ruhe'
   document.body.classList.toggle('singer',!!guest?.singer)
   document.body.classList.toggle('withGlasses',value==='thai'||value==='orange')
   for(const key of ['showGlasses','stageHeadset']){
    const control=$(key),slot='performer-'+value+'-'+key
    control.checked=localStorage.getItem(slot)!=='off'
    control.onchange=()=>localStorage.setItem(slot,control.checked?'on':'off')
   }
   if(guest?.singer)controls.bind({id:value,wear(){}})
   else if(!guest)controls.bind(host)
   selectProfile(...(guest?.actorId?[value,guest.name]:female?[value,role]:guest?[cast[Number(value)][1],guest.name]:[]))
   soft.fill(0)
   if(guest)world.add(guest.scene)
   anchor.visible=!guest
   document.body.classList.toggle('guest',!!guest)
   $('guestHelp').hidden=!guest||value==='onyx'
   reset();anchor.rotation.y=0;picker.value=value;timeline.changed()
   if(value==='onyx')select(2)
   ;[target,dist,side]=guest?guest.frame(cam,camera.aspect):[1.668,1.88,0]
   await sets.restore(guest?.actorId?value:female?value:guest?cast[Number(value)][1]:'varek')
   if(value==='onyx'&&walkueren&&usingWav())await sets.choose('walkueren','auto','onyx',false)
   message.hidden=true
  }catch(e){
   console.error('Figur',e.message)
   message.textContent='Figur konnte nicht geladen werden.'
   picker.value=guest?.actorId?guest.actorId:guest?String(cast.findIndex(c=>c[0]===guest.name)):([...performers].find(([,model])=>model===host)?.[0]??'')
  }finally{picker.disabled=false;picker.blur()}
 }
 initLibrary();installCreator(picker,changeCharacter)
 picker.onchange=()=>changeCharacter(picker.value)
 function select(i){
  cam=i;zoom=1;tilt=.03;yaw=i===2?.06:.08
  document.querySelectorAll('[data-cam]').forEach(b=>b.classList.toggle('on',+b.dataset.cam===i))
 }
 for(const b of document.querySelectorAll('[data-cam]'))b.onclick=()=>select(+b.dataset.cam)
 function swap(id,refresh=false){
  if(mode===id&&!refresh)return
  mode=id;started=clock
  document.body.classList.toggle("clipDance",id==="Ribbon"||id==="Breakdance")
  if(mic)mic.visible=id==='Sing'
  const genre=controls.genre()
  const styled=genre!=='Original'&&['Sing','Groove'].includes(id)
  const act=actions[guest||id==='SpeechDemo'?'Idle':styled?genre+id:id]
  if(old!==act){
   old?.fadeOut(.16)
   act.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(.16).play()
   if(!['Idle','Walk','Run','SpeechDemo',...stageModes].includes(id)){act.setLoop(T.LoopOnce,1);act.clampWhenFinished=true}
   old=act
  }
  $('action').textContent=styled?genre+' · '+(id==='Sing'?'Gesang':'Tanz'):names[id]
  document.querySelectorAll('[data-act]').forEach(b=>b.classList.toggle('active',b.dataset.act===id))
 }
 let liveLaugh=false
 function automatic(id){
  if(!timeline.active()&&!stageModes.includes(mode)&&mode!=='SpeechDemo'&&mode!=='Laugh')perform(id,true)
 }
 function perform(id,automaticAction=false){
  if(stageModes.includes(id)){
   if(guest&&!((id==='Sing'||id==='Groove'||id==='Breakdance')&&guest.singer)||(host===mainHost&&id==='Waltz'))return
   if(mode===id)return perform('Idle')
   if(id==='Ribbon'||id==='Breakdance')select(2)
   liveLaugh=false;down.clear();next=id;remaining=Infinity;swap(id);return
  }
  liveLaugh=id==='Laugh'&&automaticAction
  if(guest&&!['Idle','Laugh','SpeechDemo'].includes(id))return
  if(id==='Idle'){remaining=0;next='';down.clear();swap('Idle');return}
  if(mode===id){started=clock;if(!guest&&actions[id])actions[id].reset().play()}
  next=id;remaining=id==='SpeechDemo'?morph.SpeechDemo.parameterPositions.at(-1):actions[id].getClip().duration;swap(id)
 }
 function reset(){
  guest?.reset?.();perform('Idle');anchor.position.set(0,0,0);heading=0;select(1)
 }
 $('reset').onclick=reset
 document.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>perform(b.dataset.act))
 const commands={KeyH:'Breakdance',KeyO:'Ribbon',KeyV:'Sing',KeyJ:'Groove',KeyU:'Waltz',KeyL:'Laugh',KeyG:'Emote',KeyI:'Investigate',KeyT:'Turn',Space:'Jump',KeyP:'SpeechDemo'}
 window.onkeydown=e=>{
  if(document.querySelector('dialog[open]')||e.target.closest?.('#filmControls,#filmLanes'))return
  if(e.code==='Escape'&&timeline.open()){timeline.close();return}
  if(e.target.closest('#blendPanel')||$('guide').open||$('fit').open||$('studioLibrary').open)return
  if(e.target.closest?.('#score,#clipPanel')||timeline.open()&&/^(Key[WASDQEGVJHPTILOU]|Space)$/.test(e.code))return
  let c=e.code
  if(e.ctrlKey&&e.shiftKey&&c==='KeyR'){e.preventDefault();if(!e.repeat)$('record').click();return}
  if(e.ctrlKey||e.altKey||e.metaKey||e.target.tagName==='SELECT')return
  if(guest?.bank?.onyx&&e.target.closest?.('#onyxActions')&&e.target.tagName==='INPUT')return
  if(c==='Space')e.preventDefault()
  down.add(c);if(e.repeat)return
  if(guest?.bank?.onyx&&!timeline.open()){
   guest.key((c==='KeyY'||c==='KeyZ')&&/^[yz]$/i.test(e.key)?'Key'+e.key.toUpperCase():c)
   if(c==='KeyP')perform('SpeechDemo')
  }else if(commands[c])perform(commands[c])
  if(c==='Escape'){stage.classList.remove('big');perform('Idle')}
  if(/^Digit[123]$/.test(c))select(+c[5]-1)
  if(c==="KeyC")document.getElementById("camToggle").click()
  if(c==="KeyN")document.getElementById("calibrate").click()
  if(c==="KeyR")reset()
  if(c==='KeyB')$('rooms').click()
  if(c==='KeyF')$('full').click()
  if(c==='KeyM')$('listen').click()
  if(c==='KeyK')$('play').click()
 }
 $('studioLibrary').addEventListener('beforetoggle',()=>down.clear())
 window.onkeyup=e=>down.delete(e.code)
 window.onblur=()=>down.clear()
 document.addEventListener('change',e=>{if(e.target.tagName==='SELECT')e.target.blur()})
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){yaw-=e.movementX*.006;tilt=T.MathUtils.clamp(tilt+e.movementY*.004,-.38,.55)}}
 canvas.onwheel=e=>zoom=T.MathUtils.clamp(zoom*Math.exp(e.deltaY*.001),.64,1.7)
 let solo,loadingSolo
 async function prepareSolo(){
  if(solo)return
  try{
   loadingSolo??=import('./allein.js').then(m=>m.createAllein(loader))
   solo=await loadingSolo
  }finally{loadingSolo=null}
 }
 const timeline=createSequence(()=>guest?guest.bank:host.bank,()=>{reset();if(mic)mic.visible=false;select(2)},prepareSolo,async(switchActor=false)=>{
  if(switchActor)await changeCharacter('onyx')
  if(!guest?.bank?.onyx)throw Error('Seraph Onyx konnte nicht geladen werden.')
  if(!sets.active.stand)await sets.choose('walkueren','auto','onyx',false)
 })
 const singerPan=new T.Vector3(),panGoal=new T.Vector3()
 const press=k=>Number(!guest&&down.has(k))
 let film
 function animate(now,offline=null){
  timeline.restore()
  const dt=offline?.dt??Math.min(.18,(now-last)/1000)
  if(!offline)last=now
  clock+=dt
  const signal=audioState(now,dt,offline?.time,offline?.spoken)
  const cue=timeline.tick(now)
  const t=offline?.time??(timeline.open()?timeline.current():usingWav()?file.currentTime:clock)
  const motion=film.begin(signal,t,dt,cue?.solo!=null)
  signal.creatorWind=motion.controls.Wind;signal.creatorTime=t
  document.body.classList.toggle('allein',cue?.solo!=null)
  if(cue?.solo!=null){
   const label=$('soloTitle'),title=cue.title||'Am Ende Allein'
   if(label.textContent!==title)label.textContent=title
  }
  const sequence=cue?.solo!=null||!(guest||host).bank?null:cue
  signal.sequence=sequence
  signal.genre=controls.genre();signal.showMic=$('stageHeadset').checked;signal.glasses=$('showGlasses').checked
  let x=press('KeyD')-press('KeyA'),z=press('KeyW')-press('KeyS'),moving=x||z,fast=down.has('ShiftLeft')||down.has('ShiftRight')
  heading+=(press('KeyQ')-press('KeyE'))*dt*2.35
  if(remaining>0){
   remaining-=dt
   if(mode==='Turn')heading+=Math.PI/2*dt/actions.Turn.getClip().duration
   if(remaining<=0)next=''
  }
  if(moving&&mode!=='Jump'){next='';remaining=0}
  swap(next||(moving?(fast?'Run':'Walk'):'Idle'))
  if(mode!=='Laugh')liveLaugh=false
  const elapsed=clock-started
  if(moving){
   heading=Math.atan2(x,z)
   const step=dt*(fast?2.4:.702)/Math.hypot(x,z)
   anchor.position.x+=x*step;anchor.position.z+=z*step
  }
  if(mode==='Jump'){
   const air=Math.max(0,1-((elapsed*24-18)/10)**2)
   anchor.position.y=.39*air
   if(!moving&&air>0){anchor.position.z+=Math.cos(heading)*.816*dt;anchor.position.x+=Math.sin(heading)*.816*dt}
  }else anchor.position.y=0
  anchor.position.x=T.MathUtils.clamp(anchor.position.x,-1.7,1.7)
  anchor.position.z=T.MathUtils.clamp(anchor.position.z,-.24,2.4)
  anchor.rotation.y+=Math.atan2(Math.sin(heading-anchor.rotation.y),Math.cos(heading-anchor.rotation.y))*Math.min(1,dt*13)
  host.upper.restore();neck.reset();restoreHead()
  if(!guest){
   const genre=controls.genre()
   if(old&&genre!=='Original'&&['Sing','Groove'].includes(mode)){
    const length=old.getClip().duration
    if(Number.isFinite(signal.beat)){
     old.time=length*((signal.beat%4+4)%4)/4
     old.timeScale=0
    }else old.timeScale=length*({Rock:122,Metal:152,Pop:112}[genre])/240
   }
   mixer.update(dt)
   if(sequence)host.bank.apply(sequence)
  }
  const b=1-Math.exp(-dt*32)
  weights.fill(0)
  if(mode==='SpeechDemo'||(mode==='Laugh'&&!liveLaugh))weights.set(morph[mode].evaluate(elapsed))
  else{
   const phase=clock%4.7-3.3
   const blink=T.MathUtils.smoothstep(phase,0,.065)*(1-T.MathUtils.smoothstep(phase,.145,.27))
   weights[lookup['blink.L']]=weights[lookup['blink.R']]=blink
   const talk=signal.level,p=signal.power
   weights[lookup.nasalFlare]=Math.min(1,.055+.41*Math.sin(clock*Math.PI/3)**2+talk*.3*p)
   weights[lookup.browRaise]=talk*.34*p
   weights[lookup.cheekLift]=talk*.2*p
   for(const [name,value] of Object.entries(signal.visemes))
    weights[lookup[name]]=Math.min(1,value*(name==='MBP'?1:p))
   weights[lookup.gazeLR]=.33*Math.sin(clock*1.6)
  }
  if(liveLaugh){
   weights[lookup.smile]=Math.min(1,signal.level*1.4)
   weights[lookup.cheekLift]=signal.level*.65
   weights[lookup.jawOpen]=Math.max(weights[lookup.jawOpen],signal.level*.67)
  }
  driveFace(now,dt,lookup,weights,mode,signal,liveLaugh)
  cameraBody(now,guest,mode,host.upper,dt)
  musicAngles.set(...signal.music)
  musicRotation.setFromEuler(musicAngles)
  neck.head.quaternion.multiply(musicRotation)
  neck.pose()
  neck.head.position.x+=lateralOffset()
  if(!guest)host.flow?.(dt,mode)
  // Fast closure, brief contact and a slower release, independent for each eye.
  for(const eye of eyes){
   const {blink,squint}=eye
   const v=weights[blink]
   if(v>=.8&&!eye.contact)eye.until=now+65
   eye.contact=v>=.8
   const shut=eye.contact||now<eye.until?1:v
   const last=soft[blink]
   soft[blink]=shut===1?1:mix(last,shut,1-Math.exp(-dt*(shut>last?60:26)))
   weights[blink]=soft[blink]
   if(shut===1)soft[squint]=weights[squint]=0
  }
  lids.value.set(soft[eyes[0].blink],soft[eyes[1].blink])
  const visible=1-Math.max(lids.value.x,lids.value.y)
  for(const name of ['gazeLR','gazeUD']){
   const i=lookup[name]
   weights[i]*=visible;soft[i]*=visible
  }
  // The three host rigs share the contiguous jawOpen..KG target bank.
  const contact=weights[lookup.MBP]>.42||weights[lookup.SZ]+weights[lookup.FV]>.38
  const lips=1-Math.exp(-dt*(contact?88:36))
  for(let i=0;i<weights.length;i++)soft[i]=mix(soft[i],weights[i],i>=lookup.jawOpen&&i<=lookup.KG?lips:b)
  tools.hidden=!(sets.active.stand&&guest?.bank?.onyx)
  if(sets.active.stand){
   const plan=timeline.concertAt(t)
   sets.active.stand.visible=!!guest?.bank?.onyx&&(!timeline.active()||!!plan)
   tools.hidden=!sets.active.stand.visible
   if(sets.active.stand.visible){
    const song=!!plan||walkueren&&usingWav()
    showJumps(plan?.ranges??choruses)
    if(song)signal.beat=musicBeat(t)
    signal.concert={time:t,song,plan}
    for(const jump of jumps){
     jump.hidden=!song
     jump.disabled=!usingWav()||$('play').disabled
    }
    const note=song?'Sprungmarken starten zwei Sekunden vor dem Refrain.':'Für die Flügelregie „Walküren schlafen nur.wav“ laden.'
    if($('concertHint').textContent!==note)$('concertHint').textContent=note
   }
  }
  const westernPlaying=western.frame(sets.active,guest,cue,t,dt,signal)
  if(guest&&!westernPlaying)guest.pose(guestRotation.copy(trackedPose()).multiply(musicRotation),lateralOffset(),soft,lookup,mode,signal,dt,down,timeline.open(),sets.active.name==='Onyx · Sternenbastion')
  else if(!guest){
   host.regions(signal.regions)
   for(const f of faces)for(let i=0;i<soft.length;i++)f.morphTargetInfluences[i]=soft[i]
  }
  for(const m of nal){m.emissive.setHex(mode==='Run'?0xf4c933:mode==='Jump'?0x9b58e6:mode==='Emote'?0x195dff:0x3989b8);m.emissiveIntensity=1.7+.42*Math.sin(clock*2)}
  const focus=sequence&&(guest||host).bank.grip(sequence)
  const [w,h]=offline?[offline.w,offline.h]:film.size(stage.clientWidth,stage.clientHeight)
  if(!isRecording()&&(canvas.width!==w-w%2||canvas.height!==h-h%2)){renderer.setSize(w-w%2,h-h%2,false);rw=w;rh=h;camera.aspect=w/h;camera.updateProjectionMatrix()}
  const smooth=1-Math.exp(-dt*7)
  const saloonWide=cam===2&&!!sets.active.userData.saloonSource
  const fovGoal=saloonWide?49:33
  if(camera.fov!==fovGoal){
   camera.fov=Math.abs(camera.fov-fovGoal)<.01?fovGoal:mix(camera.fov,fovGoal,smooth)
   camera.updateProjectionMatrix()
  }
  const [height,distance,horizontal]=guest?guest.frame(cam,camera.aspect):[[1.906,1.668,['Ribbon','Breakdance'].includes(mode)?1.16:1.065][cam]+anchor.position.y*.86,[.94,1.88,['Ribbon','Breakdance'].includes(mode)?4.68:4.14][cam],0]
  dist=mix(dist,distance*zoom*(cam===2&&sequence?.performance?1.13:1),smooth)
  side=mix(side,horizontal,smooth)
  target=mix(target,height+(saloonWide?.23:0),smooth)
  const pos=guest?.bank?.onyx?guest.scene.position:anchor.position
  // The singing take travels well past the normal half-shot boundaries.
  panGoal.set(0,0,0)
  if(focus){
   panGoal.x=focus.x-pos.x-side
   panGoal.z=focus.z-pos.z-.1
   panGoal.y=cam===2?0:focus.y-height+(cam===0?.025:-.18)
  }
  singerPan.lerp(panGoal,1-Math.exp(-dt*10))
  camera.position.set(pos.x+side+Math.sin(yaw)*dist,target+(guest?.bank?.onyx?pos.y:0)+tilt*dist,pos.z+Math.cos(yaw)*dist).add(singerPan)
  camera.lookAt(pos.x+side+singerPan.x,target+(guest?.bank?.onyx?pos.y:0)+singerPan.y,pos.z+singerPan.z)
  western.camera(camera,t)
  sets.active.follow?.(pos)
  sets.active.updateCandles?.(t)
  if(cue?.solo!=null&&solo){
   const routed=film.ensemble.scaleVocal(cue.voice??offline?.spoken??signal.sample)
   const voice=routed&&{...routed,energy:$('lips').checked?routed.energy*(motion.tracks.voice?.power??1):0}
   solo(renderer,cue.solo,voice,canvas.width/canvas.height,null,cue.ballad,motion,
    (scene,cam,actor)=>film.render(scene,cam,actor,mode))
  }else film.render(world,camera,guest?.scene||host.model,mode)
  frameReady()
  if(test&&signal.level>.12){
   peak=Math.max(peak,soft[lookup.jawOpen])
   if(soft[lookup[signal.shape]]>.05)seen.add(signal.shape)
  }
  if(test&&mode==='SpeechDemo')for(let i=1;i<12;i++)if(soft[i]>.05)demo.add(i)
 }
 const seen=new Set(),demo=new Set()
 let peak=0,rw=0,rh=0,last=performance.now()
 const musicAngles=new T.Euler(0,0,0,'YXZ'),musicRotation=new T.Quaternion(),guestRotation=new T.Quaternion()

 cameraSetup(neck.head,automatic,test)
 setupAudio(canvas,automatic);selectProfile();await sets.restore('varek');swap('Idle')
 film=createFilm({timeline,renderer,world,anchor,camera,loader,sets,
  animate:(time,w,h,dt,spoken)=>animate(time*1000,{time,w,h,dt,spoken})})
 if(studio.project)setupProjects({timeline,sets,changeCharacter,ensemble:film.ensemble,
  snapshot:film.snapshot,restore:film.restore,rooms:film.rooms,camera:()=>({cam,zoom,tilt,yaw}),setCamera:c=>{select(c.cam);zoom=c.zoom;tilt=c.tilt;yaw=c.yaw}})
 $('loading').remove()
 function renderProbe(i){
  renderer.render(world,camera)
  window.inspect?.picture(i,canvas.toDataURL('image/png'))
  console.log('Guest',i,guest.name,mode,soft[lookup.jawOpen])
 }
 function loop(){
  if(test||document.hidden)setTimeout(loop,1000/60)
  else requestAnimationFrame(loop)
  const now=performance.now()
  if(!film.exporting&&now-last>=7)animate(now)
 }
 loop()
 if(test&&(await studio.status()).castTest){
  const wait=ms=>new Promise(r=>setTimeout(r,ms))
  for(const i of [1,2,4,8,13,12,0,3,5,6,7,9,10,11]){
   await changeCharacter(String(i))
   if(guest?.name!==cast[i][0])throw Error('Load failed '+i)
   const skin=guest.scene.getObjectByName('GuestSurface')
   if(!skin.isSkinnedMesh||skin.skeleton.bones.length!==22)throw Error('Missing guest bones')
   const bone=name=>skin.skeleton.getBoneByName(name)
   guest.scene.updateMatrixWorld(true)
   const fixed=bone('Fixed').matrixWorld.clone()
   for(const name of ['Tongue','Maxilla','Mandible','OralCavity']){
    if(!guest.scene.getObjectByName(name)?.isSkinnedMesh)throw Error('Missing oral mesh '+name+' '+i)
   }
   const articulation=new Float32Array(soft.length)
   articulation[lookup.jawOpen]=.4
   guest.pose(new T.Quaternion(),0,articulation,lookup,'Idle')
   const tipY=bone('TongueTip').position.y
   articulation[lookup.L]=1
   guest.pose(new T.Quaternion(),0,articulation,lookup,'Idle')
   if(bone('TongueTip').position.y<=tipY||bone('TongueTip').rotation.x>=0)throw Error('Tongue failed '+i)
   down.add('KeyW');down.add('KeyQ');for(const action of ['Jump','Emote','Turn','Investigate'])perform(action)
   await wait(180)
   if(mode!=='Idle'||anchor.position.length()||anchor.rotation.y)throw Error('Body moved')
   if(i===4){
    select(0);perform('SpeechDemo');await wait(650)
    console.log('Speech test',mode,Math.max(...soft.slice(0,12)))
    if(mode!=='SpeechDemo')throw Error('Missing speech demo')
    select(1);await wait(750)
   }
   perform('Laugh');await wait(640)
   renderProbe(i)
   if(i===4){await window.inspect.preview();await wait(180);await window.inspect.preview()}
   const probe=soft.slice()
   probe[lookup['blink.L']]=probe[lookup['blink.R']]=1
   guest.pose(new T.Quaternion().setFromEuler(new T.Euler(.25,.55,.18)),.02,probe,lookup,'Idle')
   renderer.render(world,camera)
   if(bone('Jaw').rotation.x<=0||bone('LidUpper_L').scale.y>.1||!fixed.equals(bone('Fixed').matrixWorld))throw Error('Guest pose failed '+i)
   await window.inspect.picture(i+20,canvas.toDataURL('image/png'))
   down.clear()
  }
  await changeCharacter('');perform('Jump');await wait(180)
  console.log('Return Varek',mode,anchor.visible)
  await studio.snapshot('finished')
 }else if(test&&(await studio.status()).cameraCheck){
  const wait=ms=>new Promise(r=>setTimeout(r,ms))
  select(0);zoom=.55;yaw=0;tilt=0
  await wait(1000)
  $('camToggle').click()
  for(let n=0;n<65&&!cameraTest().tracking;n++)await wait(250)
  await wait(800)
  console.log('FaceTest',JSON.stringify(cameraTest()),$('camLabel').textContent,'blink',soft[lookup['blink.L']],soft[lookup['blink.R']],'jaw',soft[lookup.jawOpen])
  await studio.snapshot('camtest')
  await wait(420);await studio.snapshot('wink')
  scenarioTest(3)
  $('listen').click()
  for(let n=0;n<60&&!$('listen').classList.contains('live');n++)await wait(100)
  $('fitSpeech').click()
  console.log('Direct speech opened',$('fit').open,$('camInfo').textContent)
  await wait(3400);await studio.snapshot('speechWarm');await wait(350);await studio.snapshot('speechCheck')
  await wait(2800)
  console.log('Live speech calibration',$('fitTitle').textContent,$('fitInfo').textContent,$('words').textContent)
  $('fitCancel').click();scenarioTest(0);await wait(650)
  $('fitStart').click()
  await wait(1300);await studio.snapshot('fitWarm');await wait(300);await studio.snapshot('fitPanel')
  if($('fit').open){
   $('fitRetry').click()
   const {testFit}=await import('./fit-test.js')
   console.log('Guided fit',testFit())
   await wait(200);$('fitReset').click()
  }else console.error('Wizard did not open',$('camInfo').textContent)
  if($('listen').classList.contains('live'))$('listen').click()
  await wait(650)
  scenarioTest(10)
  const directions=new Set()
  for(let i=0;i<38;i++){
   await wait(55)
   directions.add(neck.head.quaternion.toArray().map(v=>v.toFixed(3)).join(','))
  }
  console.log('Pose sweep',directions.size,'of 38',JSON.stringify(cameraTest()))
  scenarioTest(11);await wait(700)
  console.log('Stalled stream',$('camLabel').textContent,JSON.stringify(cameraTest()))
  await wait(1100);scenarioTest(5);await wait(950)
  console.log('Recovered stream',$('camLabel').textContent,JSON.stringify(cameraTest()))
  select(1);zoom=.96;tilt=.075
  for(const [id,name,view] of [[6,'neckDown',0],[7,'neckSide',.86],[8,'neckUp',-1.42],[9,'neckBack',2.8]]){
   scenarioTest(id);yaw=view
   await wait(920);await studio.snapshot('neckWarm');await wait(260);await studio.snapshot(name)
  }
  select(0);zoom=.55;yaw=0;scenarioTest(1);await wait(700)
  console.log('Both',soft[lookup['blink.L']],soft[lookup['blink.R']])
  await studio.snapshot('beforeclosed');await wait(300);await studio.snapshot('closed')
  scenarioTest(5);await wait(500)
  console.log('Reopened',lids.value.x,lids.value.y)
  await studio.snapshot('beforereopened');await wait(300);await studio.snapshot('reopened')
  scenarioTest(2);await wait(920)
  console.log('Visual laugh',mode,'jaw',soft[lookup.jawOpen])
  scenarioTest(3);await wait(1100);console.log('Lost',JSON.stringify(cameraTest()))
  scenarioTest(5);await wait(500)
  $('listen').click();await wait(400);$('record').click()
  scenarioTest(0);await wait(55);scenarioTest(1);await wait(95)
  console.log('Speech blink',lids.value.x,lids.value.y)
  scenarioTest(0);await wait(45);scenarioTest(5);await wait(65)
  console.log('Speech release',lids.value.x,lids.value.y)
  await wait(4840);$('record').click();await wait(650)
  console.log('Mic visemes',[...seen].join(','),peak)
  console.log('Audio and camera',$('listen').textContent,$('words').textContent,JSON.stringify(cameraTest()))
  if($('listen').classList.contains('live'))$('listen').click()
  perform('SpeechDemo');await wait(3450);console.log('Demo channels',demo.size,mode)
  seen.clear();loadWav(new Blob([await studio.testwav()],{type:'audio/wav'}))
  await wait(600);$('play').click();await wait(3500);console.log('WAV visemes',[...seen].join(','))
  $('mic').click()
  scenarioTest(4);$('calibrate').click();await wait(2100);console.log('Recenter',JSON.stringify(cameraTest()))
  if(cameraTest().stream)$('camToggle').click()
  await wait(800);console.log('Camera off',JSON.stringify(cameraTest()))
  await studio.snapshot('finished')
 }else if(test){
  console.log(renderer.getContext().getParameter(renderer.getContext().getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL));const wait=ms=>new Promise(r=>setTimeout(r,ms))
  await wait(4000);await studio.snapshot('studio')
  select(0);perform('Laugh');await wait(1450);await studio.snapshot('laugh')
  reset();select(2);down.add('KeyW');down.add('ShiftLeft')
  await wait(560);console.log('Bewegung',anchor.position.z,mode);down.clear()
  reset();loadWav(new Blob([await studio.testwav()],{type:'audio/wav'}))
  await wait(750);$('record').click();$('play').click()
  await wait(3200);await studio.snapshot('talk')
  await wait(4300);$('record').click();await wait(1100);console.log('Kiefer',peak,renderer.info.render.frame);console.log('Transkript',$('words').textContent);await studio.snapshot('wavtest')
  $('clear').click();$('mic').click();$('listen').click()
  await wait(850);console.log('Testreaktion',mode);await wait(3950);console.log('Testmikrofon',$('listen').textContent,$('words').textContent,$('hint').textContent)
  await studio.snapshot('microphone')
  if($('listen').classList.contains('live'))$('listen').click()
  await wait(1100);await studio.snapshot('finished')
 }
}
start().catch(e=>{console.error(e.stack||e);if($('loading'))$('loading').textContent='Startfehler · '+e.message})







