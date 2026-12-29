import {audioBands,createArticulation} from './articulation.mjs'
const mouth=createArticulation()
import {profile,calibrating,heardWords,profileVersion} from './calibration.js'
let lastLaughScore=0
import {cameraLag} from './camera.js'
import {createMotion} from './rhythm.mjs'
const musicPose=createMotion()
import {musicBeat,scanWav,receiveScan,vocalFrame,metadataReady,cancelScan} from './vocals.js'
import {Muxer,ArrayBufferTarget} from '../node_modules/webm-muxer/build/webm-muxer.mjs'
const $=id=>document.getElementById(id)
const status=(text,on=false)=>{$('status').lastElementChild.textContent=text;$('status').classList.toggle('ready',on)}
const warn=t=>$('hint').textContent=t
let samplerReady,ctx,an,processor,output,track,source,stream,rec,recording=false,mode='mic',active=false,seq=0,transcript='',partial='',ready=false,origin=0,uiTime=0,laughLock=0,speech=0,level=0
export const file=new Audio()
export const usingWav=()=>mode==='wav'
const meter=Array.from({length:36},()=>$('meter').appendChild(document.createElement('b')))
const spec=new Float32Array(512),wave=new Float32Array(1024)
const stamp=t=>[Math.floor(t/3600),Math.floor(t/60)%60,Math.floor(t)%60].map(n=>('0'+n).slice(-2)).join(':')
const bar=e=>e.style.setProperty('--pct',(e.value/e.max*100)+'%')
let hand=()=>{},captureFrame=null
export function frameReady(){captureFrame?.()}
function receive(m){
 if(receiveScan(m))return
 if(m.ready){ready=true;status('Lokal bereit',true);return}
 if(m.error){status('Analyse offline');console.error(m.error);warn('Spracherkennung nicht verfügbar.');return}
 if(m.id!==seq)return
 if(m.words!==undefined){
  if(active&&mode==='mic')heardWords(m.words,m.final)
  partial=m.words
  if(m.final){if(partial)transcript+=partial+' ';partial=''}
  const el=$('words');el.textContent=transcript+partial;el.scrollTop=el.scrollHeight
 }
 if(m.speech!==undefined)speech=m.speech
 if(m.laugh!==undefined)lastLaughScore=m.laugh
 const vocal=mode==='wav'&&vocalFrame(file.currentTime)
 if(active&&!vocal&&!calibrating()&&$('laugh').checked&&m.laugh>(mode==='mic'?profile.laugh:.24)&&performance.now()>laughLock){hand('Laugh');laughLock=performance.now()+2400}
}
function connect(){
 if(ctx)return
 ctx=new AudioContext({sampleRate:48000})
 output=ctx.createMediaStreamDestination()
 an=ctx.createAnalyser();an.fftSize=1024;an.smoothingTimeConstant=.32
 an.connect(output)
 let carry=0,token=-1
 function sample(x,start){
  if(rec?.accepting)rec.sound(x,start)
  if(!active||!ready)return
  if(token!==seq){carry=0;token=seq}
  const step=ctx.sampleRate/16000
  const out=new Int16Array(Math.ceil(x.length/step)+1)
  let n=0
  for(;carry<x.length;carry+=step){
   let sum=0,a=Math.floor(carry),b=Math.min(x.length,Math.max(a+1,Math.floor(carry+step)))
   for(let j=a;j<b;j++)sum+=x[j]
   out[n++]=Math.min(32767,Math.max(-32768,sum/(b-a)*32768))
  }
  carry-=x.length
  studio.audio({id:seq,pcm:out.slice(0,n).buffer})
 }
 samplerReady=ctx.audioWorklet.addModule('./sampler.js').then(()=>{
  processor=new AudioWorkletNode(ctx,'studio-sampler',{channelCount:1,channelCountMode:'explicit'})
  processor.port.onmessage=e=>sample(e.data.pcm,e.data.start)
  an.connect(processor);processor.connect(ctx.destination)
 }).catch(err=>{
  console.warn(err.message)
  processor=ctx.createScriptProcessor(1024,1,1)
  processor.onaudioprocess=e=>sample(e.inputBuffer.getChannelData(0),Math.round(ctx.currentTime*ctx.sampleRate)-e.inputBuffer.length)
  an.connect(processor);processor.connect(ctx.destination)
 })
 track=ctx.createMediaElementSource(file);track.connect(ctx.destination)
}
function end(){
 if(active)studio.audio({id:seq,end:true})
 active=false;speech=0;laughLock=0
 source?.disconnect();source=null
 stream?.getTracks().forEach(t=>t.stop());stream=null
 if(track)anSafe(track)
 $('listen').classList.remove('live');$('listen').lastElementChild.textContent='Mikrofon aktivieren';$('play').textContent='▶'
}
function anSafe(t){try{t.disconnect(an)}catch{}}
const history=[]
let version=-1
let autoDelay=0
function begin(){
 heardWords('',true);lastLaughScore=0;history.length=0;level=0;mouth.reset();autoDelay=0
 seq++;studio.audio({id:seq,reset:true});active=true;warn('')
}
async function toggleMic(){
 if(mode!=='mic')return
 if(active){end();return}
 try{
  connect();await ctx.resume()
  let deviceId=$('device').value
  const s=await navigator.mediaDevices.getUserMedia({audio:{...(deviceId?{deviceId:{exact:deviceId}}:{}),echoCancellation:true,noiseSuppression:true},video:false})
  if(mode!=='mic'||active){s.getTracks().forEach(t=>t.stop());return}
  stream=s;source=ctx.createMediaStreamSource(stream);source.connect(an);begin()
  stream.getAudioTracks()[0].onended=()=>{end();warn('Mikrofon getrennt.')}
  $('listen').classList.add('live');$('listen').lastElementChild.textContent='Mikrofon ausschalten'
  devices()
 }catch(e){warn('Mikrofon nicht verfügbar. Gerät und Windows-Freigabe prüfen.');console.error(e.message)}
}
async function devices(){
 const d=$('device'),value=d.value
 const inputs=(await navigator.mediaDevices.enumerateDevices()).filter(x=>x.kind==='audioinput'&&x.deviceId&&x.deviceId!=='default')
 d.replaceChildren(new Option('Standardmikrofon',''),...inputs.map((x,i)=>new Option(x.label||'Eingang '+(i+1),x.deviceId)))
 d.value=value
}
function change(m,resume=true){
 if(mode===m)return
 if(!file.paused)file.pause()
 end();mode=m;warn('');$('micro').hidden=m!=='mic';$('file').hidden=m!=='wav'
 if(m==='mic')cancelScan()
 else if(resume&&file.src&&$('play').disabled)scanWav()
 for(let n of ['mic','wav'])$(n).classList.toggle('on',m===n)
}
import {matches} from './allein-score.js'
import {songName} from './village.js'
export function loadWav(blob){
 if(songName(blob.name))$('wavMode').value='vocals'
 if(matches(blob))$('wavMode').value='vocals'
 change('wav',false);file.pause();end()
 if(file.src)URL.revokeObjectURL(file.src)
 $('play').disabled=true;$('choose').lastElementChild.textContent=blob.name||'Probe.wav'
 $('rescan').hidden=$('wavMode').value==='speech'
 file.dispatchEvent(new CustomEvent('song',{detail:blob}))
 file.src=URL.createObjectURL(blob);file.load();scanWav(blob)
}
async function togglePlay(){
 if(mode!=='wav'||$('play').disabled)return
 if(!file.paused){file.pause();return}
 try{
  connect();await ctx.resume();track.connect(an);begin();await file.play();$('play').textContent='Ⅱ'
 }catch(e){end();warn('Wiedergabe fehlgeschlagen.')}
}
export function setupAudio(canvas,action){
 const trim=$('syncOffset')
 trim.value='0'
 trim.oninput=()=>{
  $('syncLabel').textContent=(+trim.value>0?'+':'')+trim.value+' ms'
  trim.style.setProperty('--pct',(50+trim.value/5)+'%')

 }
 trim.oninput()
 hand=action;studio.feedback(receive);studio.status().then(receive)
 devices().catch(()=>{});navigator.mediaDevices.ondevicechange=devices
 $('device').onchange=()=>{if(active){end();toggleMic()}}
 $('listen').onclick=toggleMic;$('mic').onclick=()=>change('mic');$('wav').onclick=()=>change('wav')
 $('choose').onclick=()=>$('upload').click()
 $('upload').onchange=e=>{if(e.target.files[0])loadWav(e.target.files[0]);e.target.value=''}
 $('play').onclick=togglePlay
 $('headMusic').onchange=()=>{$('headPower').hidden=$('headMusic').value==='off'}
 $('musicPower').oninput=()=>{bar($('musicPower'));$('musicValue').textContent=$('musicPower').value+' %'}
 $('wavMode').onchange=()=>{file.pause();end();$('rescan').hidden=!file.src||$('wavMode').value==='speech';scanWav()}
 $('rescan').onclick=()=>{file.pause();end();scanWav(null,!$('vocalStatus').dataset.failed)}
 file.onpause=()=>{if(mode==='wav'&&active)end()}
 file.onerror=()=>{end();warn('Diese WAV-Datei konnte nicht geladen werden.')}
 file.onloadedmetadata=()=>{$('duration').textContent=stamp(file.duration).slice(3);$('seek').max=file.duration;metadataReady()}
 file.ontimeupdate=()=>{$('seek').value=file.currentTime;bar($('seek'))}
 $('seek').oninput=e=>{if(file.src){file.currentTime=+e.target.value;if(active)begin()}bar(e.target)}
 bar($('seek'))
 $('power').oninput=e=>{$('value').textContent=e.target.value+' %';bar(e.target)}
 $('clear').onclick=()=>{transcript=partial=$('words').textContent='';if(active)begin()}
 $('copy').onclick=async()=>{await navigator.clipboard.writeText($('words').textContent);$('copy').style.color='aquamarine';setTimeout(()=>$('copy').style.color='',900)}
 $('record').disabled=false
 $('record').onclick=async()=>{
  if(recording){await stopRecording();return}
  try{
   connect();await ctx.resume();await samplerReady
   const {width,height}=canvas,sampleRate=ctx.sampleRate
   const target=new ArrayBufferTarget()
   const mux=new Muxer({target,firstTimestampBehavior:'offset',video:{codec:'V_VP8',width,height,frameRate:30},audio:{codec:'A_OPUS',sampleRate,numberOfChannels:1}})
   const fail=e=>{if(rec)rec.accepting=false;console.error(e.message);warn('Aufnahmefehler: '+e.message);recording=false;captureFrame=null;paintRec()}
   const video=new VideoEncoder({output:(c,m)=>mux.addVideoChunk(c,m),error:fail})
   video.configure({codec:'vp8',width,height,bitrate:5200000,framerate:30,latencyMode:'realtime',hardwareAcceleration:'prefer-software'})
   const audio=new AudioEncoder({output:(c,m)=>mux.addAudioChunk(c,m),error:fail})
   audio.configure({codec:'opus',sampleRate,numberOfChannels:1,bitrate:96000})
   // Both tracks use the AudioContext sample clock. Worklet packets may arrive late.
   const first=Math.round(ctx.currentTime*sampleRate)
   let samples=0,count=0,lastFrame=-1,end=Infinity,finish,adjust=0
   function picture(ms){
    const index=Math.max(0,Math.round(ms*.03))
    if(index<=lastFrame||video.encodeQueueSize>5)return
    lastFrame=index
    const frame=new VideoFrame(canvas,{timestamp:Math.round(index*1000000/30)})
    video.encode(frame,{keyFrame:count++%60===0});frame.close()
   }
   function write(data){
    if(!data.length)return
    const pcm=new AudioData({format:'f32',sampleRate,numberOfFrames:data.length,numberOfChannels:1,timestamp:Math.round(1e6*samples/sampleRate),data})
    audio.encode(pcm);pcm.close();samples+=data.length
   }
   function pad(until){while(samples<until)write(new Float32Array(Math.min(4096,until-samples)))}
   captureFrame=()=>{
    const mic=mode==='mic'&&active
    const target=mic?autoDelay+Number(trim.value):0
    adjust+=Math.max(-8,Math.min(8,target-adjust))
    picture((ctx.currentTime-first/sampleRate)*1000-adjust)
   }
   picture(0)
   rec={
    accepting:true,
    sound(data,start){
     const from=start-first
     pad(Math.min(end,Math.max(0,from)))
     const skip=Math.max(0,samples-from)
     if(skip<data.length)write(data.subarray(skip,skip+Math.min(data.length-skip,end-samples)))
     if(samples>=end)finish?.()
    },
    async save(){
     end=Math.max(samples,Math.round(ctx.currentTime*sampleRate)-first)
     if(samples<end)await new Promise(resolve=>{finish=resolve;setTimeout(resolve,200)})
     this.accepting=false
     pad(end)
     picture(Math.max(0,end*1000/sampleRate-33))
     console.debug('Sync ms',Math.round(samples*1000/sampleRate),Math.round(lastFrame*1000/30),Math.round(adjust))
     await Promise.all([video.flush(),audio.flush()]);video.close();audio.close()
     mux.finalize()
     return studio.save(target.buffer)
    }
   }
   origin=performance.now();recording=true;paintRec()
  }catch(e){warn('Aufnahme nicht verfügbar.');console.error(e.message)}
 }
}
async function stopRecording(){
 recording=false;captureFrame=null;paintRec();document.getElementById('record').disabled=true
 try{if(!await rec.save())warn('Speichern abgebrochen.')}catch(e){warn('Speichern fehlgeschlagen.');console.error(e.message)}
 finally{rec=null;document.getElementById('record').disabled=false}
}
function paintRec(){
 $('record').classList.toggle('live',recording)
 $('record').lastElementChild.textContent=recording?'Aufnahme stoppen':'Aufnahme starten'
 $('tagtext').textContent=recording?'REC':'Vorschau'
 $('tagtext').parentElement.classList.toggle('live',recording)
}
export function audioState(time,dt=1/60,offline,spoken){
 if(Number.isFinite(offline)){
  const f=vocalFrame(offline)??spoken,rms=f?.energy||0
  if(offline===0)mouth.reset()
  const a=mouth.sample(rms,f?.bands||[],dt,.009,2.8)
  return {...a,bands:f?.bands||[],level:$('lips').checked?a.level:0,visemes:$('lips').checked?a.visemes:{},music:[0,0,0],beat:musicBeat(offline),rms,power:+$('power').value/75,baseline:0,faceDelay:0,vocalOnly:!!f,mic:false,speech:0,laugh:0,active:true}
 }
 let rms=0
 const vocal=active&&mode==='wav'&&vocalFrame(file.currentTime)
 if(an&&active){
  an.getFloatTimeDomainData(wave);if(!vocal)an.getFloatFrequencyData(spec)
  rms=Math.sqrt(wave.reduce((s,n)=>s+n*n,0)/wave.length)
 }
 const inputRms=rms
 if(vocal)rms=vocal.rms
 level+=(Math.min(1,Math.sqrt(Math.max(0,rms-(mode==='mic'?profile.noise:.009)))*(mode==='mic'?profile.mic:2.8))-level)*.72
 if(time-uiTime>54){
  uiTime=time;let dB=20*Math.log10(inputRms||1e-6)
  $('db').textContent=dB< -65?'−∞ dB':Math.round(dB)+' dB'
  meter.forEach((b,i)=>b.style.background=i<(dB+60)*.6?(i>32?'#fc807a':i>27?'#faca75':'#73dfbd'):'')
  $('detected').textContent=time<laughLock?'Lachen':!active?'Kein Signal':vocal?(level>.08?'Stimme':'Keine Stimme'):level>.08||speech>.48?'Sprache':'Hört zu …'
  $('time').textContent=stamp(recording?(time-origin)/1000:mode==='wav'?file.currentTime:0)
 }
 let baseline=0,faceDelay=0
 if(version!==profileVersion){mouth.reset();history.length=0;version=profileVersion;laughLock=0;lastLaughScore=0}
 const bands=vocal?vocal.bands:active&&an?audioBands(spec,ctx.sampleRate):[]
 let articulation=mouth.sample(vocal?vocal.energy:rms,bands,dt,
  mode==='mic'?profile.noise:.009,mode==='mic'?profile.mic:2.8)
 if(active&&mode==='mic'){
  const lag=cameraLag()
  const latency=1000*(stream?.getAudioTracks()[0]?.getSettings().latency||0)
  baseline=lag?Math.max(0,lag-latency)-42:0
  const difference=lag?baseline+(profile.align||0):0
  faceDelay=Math.max(0,-difference)
  autoDelay=lag?42+Math.max(0,difference):0
  // Match the speech sample to the camera pose, accounting for the analyser window and smoothing.
  const sampleTime=ctx.currentTime*1000
  history.push({stamp:sampleTime,...articulation})
  const target=sampleTime-Math.max(0,autoDelay-42)
  while(history.length>1&&history[1].stamp<=target)history.shift()
  articulation=history[0]
 }
 const music=musicPose(dt,mode==='wav'?$('headMusic').value:'off',+$('musicPower').value/100,
  musicBeat(file.currentTime),active&&!file.paused?inputRms:0)
 return {music,bands,sample:{energy:rms,rms,bands},beat:mode==='wav'&&active&&!file.paused?musicBeat(file.currentTime):null,baseline,faceDelay,vocalOnly:!!vocal,mic:active&&mode==='mic',speech,rms,laugh:lastLaughScore,level:$('lips').checked?articulation.level:0,shape:articulation.shape,visemes:$('lips').checked?articulation.visemes:{},power:+$('power').value/75,active}
}
export const isRecording=()=>recording







