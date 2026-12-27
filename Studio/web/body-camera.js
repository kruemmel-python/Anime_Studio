import {targets} from './hand-ik.js'
let hw,hready=false,hbusy=false,hands,htimer,hfailed=false,hLast=-Infinity,chin
let history=[],windowed=[],hipBlend=0,previousHip
export function setChin(p,time){if(p)chin={...p,time}}
function stopHands(){
 clearTimeout(htimer);hw?.terminate();hw=null
 hready=hbusy=false;hands=null;hLast=-Infinity
}
function handError(e){console.warn('Hände',e);stopHands();hfailed=true}
async function startHands(path){
 try{
  const w=hw=new Worker('./pose-worker.js')
  w.onerror=e=>{if(hw===w)handError(e.message)}
  htimer=setTimeout(()=>handError('Startzeit überschritten'),15000)
  w.onmessage=({data})=>{
   if(hw!==w)return
   clearTimeout(htimer);hbusy=false
   if(data.error)return handError(data.error)
   if(data.ready){hready=true;return}
   if(data.epoch===epoch&&data.image.length)hands=data
  }
  const model=await fetch('./hand_landmarker.task').then(r=>r.arrayBuffer())
  if(hw===w)w.postMessage({init:true,hands:true,model,lib:path+'vision_bundle.mjs',wasm:path+'wasm'},[model])
 }catch(e){if(hw)handError(e.message)}
}
function stableAngles(p){
 const shoulder=relative({...p,pitch:null,lean:null},neutral)
 const hip=p.pitch!==null&&neutral.pitch!==null
 if(hip)previousHip=relative(p,neutral)
 hipBlend+=(Number(hip)-hipBlend)*.13
 if(previousHip)shoulder.lerp(previousHip,hipBlend*.68)
 windowed.push(shoulder)
 if(windowed.length>3)windowed.shift()
 const result=shoulder.clone()
 if(windowed.length===3)for(const axis of ['x','y','z'])result[axis]=windowed.map(v=>v[axis]).sort((a,b)=>a-b)[1]
 return result
}
import {measure,relative} from './upper-body.js'
const $=id=>document.getElementById(id)
let worker,ready=false,busy=false,running=false,epoch=0,last=-Infinity,timeout
let neutral,latest,reference=[],failure='',available=true,paused=false
const mode=()=>$('bodyMode').value
function status(message){
 const el=$('bodyInfo')
 if(el.textContent!==message)el.textContent=message
}
export function resetBody(){
 hands=chin=previousHip=null;history=[];windowed=[];hipBlend=0
 epoch++;reference=[];latest=neutral=null
}
function shutdown(){
 stopHands();hfailed=false
 clearTimeout(timeout);worker?.terminate();worker=null
 ready=busy=false;last=-Infinity;resetBody()
}
function fail(error){
 console.warn('Oberkörper',error)
 shutdown();failure='Körpererkennung nicht verfügbar. Zum erneuten Laden aus- und einschalten.'
 status(failure)
}
async function configure(){
 shutdown();failure=''
 if(!running||mode()==='off'||!available)return
 status('Körpermodell wird geladen …')
 try{worker=new Worker('./pose-worker.js')}catch(e){fail(e.message);return}
 const w=worker
 w.onerror=e=>{if(worker===w)fail(e.message)}
 timeout=setTimeout(()=>{if(worker===w)fail('Startzeit überschritten')},15000)
 w.onmessage=({data})=>{
  if(worker!==w)return
  clearTimeout(timeout)
  busy=false
  if(data.error){fail(data.error);return}
  if(data.ready){ready=true;return}
  if(data.epoch!==epoch||performance.now()-data.time>350)return
  const p=measure(data.image,data.world,$('mirror').checked)
  if(!p){if(!neutral)reference=[];return}
  if(!neutral){
   reference.push(p)
   if(reference.length<9)return
   neutral={}
   for(const name of ['width','center','roll','yaw','pitch','lean']){
    const values=reference.map(sample=>sample[name]).filter(Number.isFinite).sort((a,b)=>a-b)
    neutral[name]=values.length>=5?values[Math.floor(values.length/2)]:null
   }
   reference=[]
  }
  const arms=mode()==='arms'
  const fresh=hands&&Math.abs(data.time-hands.time)<155?hands:null
  const face=chin&&Math.abs(data.time-chin.time)<200?chin:null
  latest={time:data.time,angles:stableAngles(p),arms:arms?p.arms:null,
   targets:arms?targets(data,fresh,face,$('mirror').checked,history):null}
 }
 try{
  const path=new URL('../node_modules/@mediapipe/tasks-vision/',import.meta.url).href
  if(mode()==='arms')startHands(path)
  const model=await fetch('./pose_landmarker_lite.task').then(r=>r.arrayBuffer())
  if(worker===w)w.postMessage({init:true,model,lib:path+'vision_bundle.mjs',wasm:path+'wasm'},[model])
 }catch(e){if(worker===w)fail(e.message)}
}
export function setupBody(){
 const picker=$('bodyMode')
 const value=localStorage.getItem('kryth-body-mode')
 if(['torso','arms'].includes(value))picker.value=value
 picker.onchange=()=>{localStorage.setItem('kryth-body-mode',mode());configure()}
 $('mirror').addEventListener('change',resetBody)
}
export function bodyCamera(on){
 running=on
 if(on)configure()
 else shutdown()
}
export function bodyFrame(source,time){
 if(paused)return
 if(hready&&!hbusy&&time-hLast>=45){
  try{
   hbusy=true;hLast=time
   const frame=source instanceof VideoFrame?source.clone():new VideoFrame(source,{timestamp:Math.round(time*1000)})
   hw.postMessage({frame,time,epoch},[frame])
   htimer=setTimeout(()=>handError('Keine Antwort'),1800)
  }catch(e){handError(e.message)}
 }
 if(!ready||busy||time-last<29)return
 last=time;busy=true
 try{
  const frame=source instanceof VideoFrame?source.clone():new VideoFrame(source,{timestamp:Math.round(time*1000)})
  worker.postMessage({frame,time,epoch},[frame])
  timeout=setTimeout(()=>fail('Keine Antwort'),1800)
 }catch(e){fail(e.message)}
}
export function bodyPose(now,guest,action,calibrating){
 if(available===!!guest){
  available=!guest;configure()
 }
 paused=calibrating||!['Idle','Laugh'].includes(action)
 const active=available&&running&&!paused&&ready&&latest&&now-latest.time<390
 let text
 if(!available)text='Bei Gästen bleibt der Körper in Ruhe.'
 else if(mode()==='off')text='Für Varek, Veyra und Phoenix.'
 else if(!running)text='Webcam einschalten und beide Schultern zeigen.'
 else if(failure)text=failure
 else if(paused)text='Pausiert während der Aktion oder Justierung.'
 else if(!ready)text='Körpermodell wird geladen …'
 else if(!active)text=reference.length?'Aufrecht und ruhig halten …':'Beide Schultern zeigen.'
 else if(mode()==='arms'){
  const count=latest.targets.filter(t=>t?.hand).length
  text=hfailed?'Oberkörper aktiv. Handmodell nicht verfügbar.':!hready?'Handmodell wird geladen …':
   count===2?'Oberkörper aktiv · Beide Hände erkannt.':count===1?'Oberkörper aktiv · Eine Hand erkannt.':'Oberkörper aktiv · Hände ins Bild halten.'
 }else text='Oberkörper aktiv.'
 status(text)
 return active?latest:null
}
