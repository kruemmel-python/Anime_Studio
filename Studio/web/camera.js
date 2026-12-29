import {setChin,setupBody,bodyCamera,bodyFrame,bodyPose,resetBody} from './body-camera.js'
import {eyePoints,addAperture,lidValue,measureRegions,mergeRegions} from './eyelids.js'
import {delayed} from './synchrony.mjs'
const mouths=[],channels=[]
const filteredRegions=Object.create(null)
export function faceChannels(delay){
 if(!tracking||!current)return null
 const {c,rest}=current
 const mirror=$('mirror').checked
 const data={}
 for(const [key,value] of Object.entries(c)){
  if(key.startsWith("mesh"))continue
  const name=mirror?key.replace(/Left$|Right$/,s=>s==='Left'?'Right':'Left'):key
  data[name]=clamp(value-Math.min(.25,rest[key]||0)*.85-.018)
 }
 data.jawOpen=clamp(data.jawOpen*profile.jaw)
 return delayed(channels,performance.now(),delay,data)
}
let version=-1
import {profile,profileVersion,calibrating,setupCalibration,sampleFit,gaze} from './calibration.js'
import {makeBlink} from './blink.mjs'
let blinkPair=makeBlink()
import * as T from 'three'
const $=id=>document.getElementById(id)
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
const video=document.createElement('video')
video.muted=true;video.playsInline=true
let detector,stream,loading,session=0,lastVideo=-1,tracking=false,neutral=null,collect=[],current=null,started=0,action,amount=0,lastLaugh=-5000,smiling=0,head,base
let slide=0
const filtered=new T.Quaternion()
const rotation=new T.Quaternion(),offset=new T.Quaternion(),unit=new T.Quaternion()
let reader=null,pending=null,received=0,age=0,retries=0
const surface=document.createElement('canvas')
const pixels=surface.getContext('2d',{alpha:false})
async function pump(token,input){
 let previous=null
 try{
  while(token===session){
   const {done,value}=await input.read()
   if(done)break
   if(token!==session){value.close();return}
   if((fake&&scenario===11)||value.timestamp===previous){value.close();continue}
   previous=value.timestamp
   pending?.close()
   pending=value
   received=performance.now()
   bodyFrame(value,received)
   retries=0
  }
 }catch(err){if(token===session)console.warn('Video',err.message)}
}
function recover(){
 if(retries){stop('Kamera hängt');return}
 const ref=neutral
 begin(ref,true)
}
export function cameraLag(){
 return tracking?age+profile.steady*650:0
}
let maxError=0,fake=false,found=0,scenario=0,disabled=false
function state(s){
 if($('camLabel').textContent!==s)$('camLabel').textContent=s
 $('camToggle').classList.toggle('enabled',!!stream)
 $('camToggle').setAttribute('aria-pressed',String(!!stream))
 $('calibrate').disabled=!stream
}
async function list(){
 const select=$('camDevice'),choice=select.value
 const cams=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'&&d.deviceId)
 select.replaceChildren(new Option('Standardkamera',''),...cams.map((d,i)=>new Option(d.label||'Kamera '+(i+1),d.deviceId)))
 if(cams.some(d=>d.deviceId===choice))select.value=choice
}
let worker=null,busy=false,submitted=0
async function startDetector(){
 if(!window.MediaStreamTrackProcessor)return model()
 try{
  const data=await fetch('./face_landmarker.task').then(r=>r.arrayBuffer())
  const path=new URL('../node_modules/@mediapipe/tasks-vision/',import.meta.url).href
  worker=new Worker('./face-worker.js')
  await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('Zeitüberschreitung')),9000)
   worker.onerror=e=>reject(Error(e.message))
   worker.onmessage=({data})=>{clearTimeout(timeout);if(data.ready)resolve();else reject(Error(data.error))}
   worker.postMessage({init:true,model:data,lib:path+'vision_bundle.mjs',wasm:path+'wasm',options:{runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true,minFaceDetectionConfidence:.52,minTrackingConfidence:.5}},[data])
  })
  worker.onerror=e=>fallback(e.message)
  worker.onmessage=({data})=>{
   busy=false
   if(data.error){fallback(data.error);return}
   if(data.token===session&&stream&&performance.now()-data.time<250)accept(data.time,data.matrix,data.scores,data.eyes,data.aspect,data.chin)
  }
  return {close:()=>worker?.terminate()}
 }catch(e){
  console.warn('Worker fallback',e.message)
  worker?.terminate();worker=null
  return model()
 }
}
function fallback(message){
 console.warn('Worker beendet',message)
 worker?.terminate();worker=null;busy=false
 detector=null
 loading=model().then(m=>detector=m).catch(()=>{loading=null;stop('Kamerafehler')})
}
async function model(){
 const {FaceLandmarker,FilesetResolver}=await import('../node_modules/@mediapipe/tasks-vision/vision_bundle.mjs')
 const path=new URL('../node_modules/@mediapipe/tasks-vision/wasm',import.meta.url).href
 const files=await FilesetResolver.forVisionTasks(path)
 const binary=await fetch(files.wasmBinaryPath).then(r=>r.arrayBuffer())
 files.wasmBinaryPath=URL.createObjectURL(new Blob([binary],{type:'application/wasm'}))
 const data=await fetch('./face_landmarker.task').then(r=>r.arrayBuffer())
 try{return await FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetBuffer:new Uint8Array(data),delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true,minFaceDetectionConfidence:.52,minTrackingConfidence:.5})}finally{URL.revokeObjectURL(files.wasmBinaryPath)}
}
function stop(reason='Webcam aus'){
 bodyCamera(false)
 blinkPair=makeBlink()
 session++;stream?.getTracks().forEach(t=>t.stop());stream=null
 reader?.cancel().catch(()=>{});reader=null
 pending?.close();pending=null;received=age=0
 video.pause();video.srcObject=null;current=null;tracking=false;neutral=null;collect=[];lastVideo=-1;started=0;smiling=0
 state(reason)
}
function center(){
 resetBody()
 if(!stream)return
 blinkPair=makeBlink();neutral=null;collect=[];current=null;tracking=false;state('Neutral schauen …')
}
async function begin(ref=null,retry=false){
 retries=retry?retries+1:0
 stop();const token=session;started=performance.now();state('Kamera startet …')
 try{
  loading??=startDetector().catch(e=>{loading=null;throw e})
  detector=await loading
  if(token!==session)return
  const id=$('camDevice').value
  const s=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30},...(id?{deviceId:{exact:id}}:{})},audio:false})
  if(token!==session){s.getTracks().forEach(t=>t.stop());return}
  stream=s
  bodyCamera(true)
  const track=s.getVideoTracks()[0]
  track.onended=()=>{if(token===session)stop('Kamera getrennt')}
  received=performance.now()
  if(window.MediaStreamTrackProcessor){
   reader=new MediaStreamTrackProcessor({track,maxBufferSize:1}).readable.getReader()
   pump(token,reader)
  }else{
   video.srcObject=s
   await video.play()
  }
  if(token===session){center();neutral=ref;list().catch(()=>{})}
 }catch(e){
  if(token!==session)return
  console.error('Kamera',e.name,e.message)
  stop(({NotAllowedError:'Zugriff verweigert',NotFoundError:'Keine Webcam',NotReadableError:'Kamera belegt'})[e.name]||'Kamerafehler')
  $('camOptions').hidden=false
  $('camInfo').textContent=detector?'Windows-Kamerazugriff und Geräteauswahl prüfen.':'Das lokale Gesichtsmodell konnte nicht starten.'
 }
}
export function setHead(bone){head=bone;base=head.quaternion.clone()}
export function cameraSetup(bone,perform,test){
 setupBody()
 setHead(bone);action=perform;fake=test
 $('camToggle').onclick=()=>{if(stream||started)stop();else{$('camInfo').textContent='Neutral in die Kamera schauen. Nur die Figur erscheint in der Aufnahme.';begin()}}
 $('settings').onclick=()=>{$('camOptions').hidden=!$('camOptions').hidden;if(!$('camOptions').hidden)list().catch(()=>{})}
 $('camDevice').onchange=()=>{if(stream||started)begin()}
 $('calibrate').onclick=center
 setupCalibration(()=>neutral,ref=>{neutral=ref;current=null;tracking=false;collect=[]},center)
 $('hideCam').onclick=()=>$('camOptions').hidden=true
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#camera'))$('camOptions').hidden=true})
 window.addEventListener('pagehide',()=>{stop();detector?.close()})
}
function read(now){
 if(!stream)return
 if(now-received>1600){recover();return}
 if(!detector)return
 if(worker){
  if(busy){if(now-submitted>1300)fallback('Keine Antwort');return}
  if(!pending)return
  const frame=pending;pending=null;busy=true;submitted=now
  worker.postMessage({frame,time:received,token:session},[frame])
  return
 }
 let image=video
 if(reader){
  if(!pending)return
  const frame=pending
  pending=null
  try{
   if(surface.width!==frame.displayWidth||surface.height!==frame.displayHeight){
    surface.width=frame.displayWidth;surface.height=frame.displayHeight
   }
   pixels.drawImage(frame,0,0)
   image=surface
  }finally{frame.close()}
 }else{
  if(video.readyState<2||video.currentTime===lastVideo)return
  lastVideo=video.currentTime;received=now;retries=0
  bodyFrame(video,now)
 }
 const result=detector.detectForVideo(image,now)
 const matrix=result.facialTransformationMatrixes?.[0]?.data
 const scores=result.faceBlendshapes?.[0]?.categories
 accept(now,matrix,scores,eyePoints(result.faceLandmarks?.[0]),image===video?video.videoWidth/video.videoHeight:image.width/image.height,result.faceLandmarks?.[0]?.[152])
}
function accept(now,matrix,scores,eyes,aspect,chin){
 setChin(chin,now)
 if(!matrix||!scores){if(!neutral)collect=[];return}
 if(!matrix.every(Number.isFinite))return
 const delay=clamp(performance.now()-now,0,220)
 age=age?age*.9+delay*.1:delay
 found++
 const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(new T.Matrix4().fromArray(matrix))).normalize()
 const c=Object.fromEntries(scores.map(x=>[x.categoryName,x.score]))
 addAperture(c,eyes,aspect)
 measureRegions(c,eyes,aspect)
 if(!neutral){
  collect.push({q,c,x:matrix[12]})
  if(collect.length<12)return
  const ref=collect[0].q.clone()
  for(let i=1;i<collect.length;i++)ref.slerp(collect[i].q,1/(i+1))
  const rest={}
  for(let key in c)rest[key]=collect.reduce((s,x)=>s+x.c[key],0)/collect.length
  neutral={q:ref.invert(),rest,x:collect.reduce((sum,r)=>sum+r.x,0)/collect.length};collect=[]
 }
 mergeRegions(c,neutral.rest)
 if(fake&&scenario!==4){
  // The static test fixture verifies detection only. Drive the rig with synthetic control values.
  if(disabled)return
  current={time:now,q:new T.Quaternion().setFromEuler(new T.Euler(...({6:[.58,-.54,.56],7:[.3,.96,-.55],8:[-.58,-.35,.2],9:[.56,.94,.55]}[scenario]||[.12,.34,.15]),'YXZ')),c:{eyeBlinkLeft:scenario===0||scenario===1?.52:0,eyeBlinkRight:scenario===1?.31:0,jawOpen:scenario===2?.55:.18,mouthSmileLeft:scenario===2?.85:.45,mouthSmileRight:scenario===2?.85:.45},rest:{}}
 }else current={time:now,slide:(matrix[12]-neutral.x)*.01,q:q.multiply(neutral.q),c,rest:neutral.rest}
 if(fake&&scenario===10){
  current.slide=.08*Math.sin(now*.004)
  const t=(now-started)*.005
  current.q.setFromEuler(new T.Euler(.71*Math.sin(t),1.08*Math.sin(1.7*t),.65*Math.cos(t),'YXZ'))
 }
 tracking=true;state('Gesicht aktiv')
}
export function restoreHead(){if(head)head.quaternion.copy(base)}
export function driveFace(now,dt,lookup,weights,mode,signal,liveLaugh=false){
 if(!head)return
 if(version!==profileVersion||!tracking){
  mouths.length=0;channels.length=0
  for(const n in filteredRegions)delete filteredRegions[n]
  if(version!==profileVersion){blinkPair=makeBlink();smiling=0;lastLaugh=-5000;version=profileVersion}
 }
 base.copy(head.quaternion)
 try{read(now)}catch(e){console.error(e.message);stop('Kamerafehler')}
 if(stream&&now-(current?.time||started)>175){
  if(tracking)blinkPair=makeBlink()
  tracking=false;smiling=0
  state(now-received>350?'Kein Kamerabild':collect.length?'Neutral schauen …':'Gesicht gesucht')
 }
 amount+=((tracking?1:0)-amount)*(1-Math.exp(-dt*12))
 sampleFit(now,tracking?current:null,signal)
 const raw=faceChannels(signal.faceDelay)
 signal.channels=raw
 if(raw&&mode!=='SpeechDemo'&&(mode!=='Laugh'||liveLaugh)){
  const allowMouth=!signal.vocalOnly&&$('lips').checked
  for(const [name,value] of Object.entries(raw)){
   const target=!allowMouth&&/^(jaw|mouth|tongue)/.test(name)?0:clamp(value*signal.power)*amount
   filteredRegions[name]=(filteredRegions[name]||0)+(target-(filteredRegions[name]||0))*(1-Math.exp(-dt*33))
  }
  signal.regions=filteredRegions
 }
 const mirror=$('mirror').checked
 const gain=+$('camGain').value/100
 if(tracking&&current){
  const {c,rest,q}=current
  // Reflect the measured orientation about the camera plane without Euler limits.
  offset.copy(q)
  if(profile.pitch!==1||profile.yaw!==1||profile.roll!==1){
   const angles=new T.Euler().setFromQuaternion(q,'YXZ')
   angles.x*=profile.pitch;angles.y*=profile.yaw;angles.z*=profile.roll
   offset.setFromEuler(angles)
  }
  if(mirror){offset.y*=-1;offset.z*=-1}
  if(gain!==1)offset.slerpQuaternions(unit,offset.clone(),gain)
  const val=(n,k=1)=>clamp((c[n]||0)-Math.min(rest[n]||0,.25)*.85-.018)*k
  const pair=n=>(val(n+'Left')+val(n+'Right'))*.5
  const set=(n,v)=>{const i=lookup[n];if(i!==undefined)weights[i]+=amount*(v-weights[i])}
  let smile=clamp(pair('mouthSmile')*profile.smile)
  let open=clamp(val('jawOpen',liveLaugh?(profile.laughJaw||profile.jaw):profile.jaw))
  let round=clamp(val('mouthPucker')+.72*val('mouthFunnel'))
  let spread=clamp(pair('mouthStretch')*1.7),press=clamp(val('mouthClose')+pair('mouthPress'))
  ;({smile,open,round,spread,press}=delayed(mouths,now,signal.faceDelay||0,{smile,open,round,spread,press}))
  const express=signal.power
  if(mode!=='SpeechDemo'){
   const lid=side=>lidValue(c,rest,side,profile)
   const [left,right]=blinkPair(current.time,lid('Left'),lid('Right'),profile.winks)
   const tightening=side=>Math.max(0,(c['eyeSquint'+side]||0)-(profile.eyes?.[side]?.squint??rest['eyeSquint'+side]??0)-.035)
   const squint=left!==right?0:clamp((tightening('Left')+tightening('Right'))*.275)
   for(const [suffix,b] of [['L',mirror?right:left],['R',mirror?left:right]]){
    set('blink.'+suffix,b)
    set('squint.'+suffix,clamp((squint-.32*val('eyeWide'+((suffix==='L')!==mirror?'Left':'Right')))*(1-b),-.32,1))
   }
   set('browRaise',clamp((val('browInnerUp')+.72*pair('browOuterUp')-.62*pair('browDown'))*express,-.62,1))
   set('cheekLift',clamp((pair('cheekSquint')+.44*smile)*express))
   const [x,y]=gaze(c),[x0,y0]=gaze(rest)
   set('gazeUD',clamp((y-y0)*profile.eyeY,-1,1))
   set('gazeLR',clamp((x-x0)*profile.eyeX*(mirror?-1:1),-1,1))
   if(!signal.vocalOnly&&(mode!=='Laugh'||liveLaugh)){
    const speech=$('lips').checked
    const jaw=speech?open:0
    const o=speech?round:0

    const lip={jawOpen:jaw*(1-o)*(1-spread*.38),O:jaw*o,U:o*(1-jaw)*.76,I:jaw*spread*.35,MBP:press*(1-jaw)}
    // Blend in camera articulation without erasing any of the audio visemes.
    const voice=signal.active?clamp(signal.level*6)*(liveLaugh?.32:1):0
    const contact=clamp(press*(1-jaw))
    const seal=weights[lookup.MBP]
    for(const n of 'jawOpen AA E I O U MBP FV L SZ TD KG'.split(' ')){
     const observed=clamp((lip[n]||0)*express)
     const spoken=weights[lookup[n]]
     const mix=n==='MBP'?Math.max(spoken,observed):
      (spoken*.76+observed*.32)*(1-contact)*(1-.8*seal)
     set(n,clamp(observed*(1-voice)+mix*voice))
    }
    set('smile',clamp((smile+.24*pair('mouthDimple')-.72*pair('mouthFrown'))*express,-.7,1))
   }
   if(mode!=='Laugh')weights[lookup.nasalFlare]=clamp(weights[lookup.nasalFlare]+.35*pair('noseSneer')+.2*open)
   if(!signal.vocalOnly&&!calibrating()&&smile>.59&&open>.36&&(!signal.active||signal.level<.08)&&$('laugh').checked){
    smiling+=dt
    if(smiling>.19&&now-lastLaugh>3200&&mode==='Idle'){
     action('Laugh');lastLaugh=now;smiling=-1.9
    }
   }else smiling=0
  }
 }else offset.identity()
 if(tracking){
  // Time-based smoothing with a shorter response on fast turns. Never clamp the pose.
  const distance=filtered.angleTo(offset)
  const tau=Math.max(.022,profile.steady/(1+distance*4))
  filtered.slerp(offset,1-Math.exp(-dt/tau))
  // Cancel the idle clip's head and torso sway in character space.
  if(mode==='Idle'){
   const torso=head.parent.parent.quaternion.clone().multiply(head.parent.quaternion)
   rotation.copy(torso.invert()).multiply(filtered)
  }else rotation.copy(filtered)
 }else {filtered.identity();rotation.slerp(unit,1-Math.exp(-dt*26))}
 if(mode==='Idle'&&tracking)head.quaternion.copy(rotation)
 else head.quaternion.multiply(rotation)
 const lateral=tracking?(current.slide||0)*profile.slide*(mirror?-1:1):0
 slide+=(.043*Math.tanh(lateral/.043)-slide)*(1-Math.exp(-dt/.066))
 if(fake&&scenario===10&&tracking){
  const actual=head.parent.parent.quaternion.clone().multiply(head.parent.quaternion).multiply(head.quaternion)
  const expected=filtered.clone()

  maxError=Math.max(maxError,actual.angleTo(expected)*180/Math.PI)
 }
}
export function scenarioTest(n){if(fake){scenario=n;disabled=n===3}}
export function cameraTest(){return {worker:!!worker,maxError,direct:!!reader,lag:cameraLag(),found,tracking,stream:!!stream,rotation:rotation.angleTo(unit)}}


export function lateralOffset(){return slide}

export function cameraBody(now,guest,mode,rig,dt){
 const pose=bodyPose(now,guest,mode,calibrating())
 if(guest||!['Idle','Laugh'].includes(mode)){rig.clear();return}
 rig.apply(pose,dt,tracking)
}
export function trackedPose(){return tracking?filtered:unit}
