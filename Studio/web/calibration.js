import {reading,reference,fitEye,lidValue} from './eyelids.js'
import * as T from 'three'
const $=id=>document.getElementById(id)
const clamp=T.MathUtils.clamp
import {estimateSync} from './synchrony.mjs'
let key,character,refresh=()=>{},restoring=false
const controls={power:75,camGain:100,align:0,syncOffset:0}
export let profileVersion=0
export const defaults={slide:.42,pitch:1,yaw:1,roll:1,noise:.009,mic:2.8,jaw:1.85,smile:1.35,laugh:.24,eyeX:1,eyeY:1.8,blinkL:.44,blinkR:.44,steady:.048}
export const profile={...defaults}
function apply(values){
 for(const k of Object.keys(profile))delete profile[k]
 Object.assign(profile,defaults,values)
 profileVersion++
 restoring=true
 for(const [id,fallback] of Object.entries(controls)){
  const input=$(id)
  input.value=Number.isFinite(profile[id])?profile[id]:fallback
  input.dispatchEvent(new Event('input'))
 }
 restoring=false
}
function persist(values){
 try{localStorage.setItem(key,JSON.stringify(values));refresh();return true}
 catch{$('persona').textContent=character+' · Speichern fehlgeschlagen';return false}
}
export function selectProfile(id='varek',name='Varek'){
 character=name
 key='kryth.face.v2.'+id
 let saved=null
 try{
  saved=JSON.parse(localStorage.getItem(key))
  if(!saved&&id==='varek'&&!localStorage.getItem(key)){
   const old=JSON.parse(localStorage.getItem('varek.personal.v1'))
   if(old||localStorage.getItem('micTrim')){
    saved={...defaults,...old,syncOffset:Number(localStorage.getItem('micTrim')||0)}
    persist(saved)
   }
  }
 }catch{}
 apply(saved&&Object.keys(defaults).every(k=>Number.isFinite(saved[k]))?saved:{})
 refresh()
}
// Count only extensions of the current utterance, never the existing transcript.
let partialCount=0,newWords=0,held=false,summary=''
export function heardWords(text,final){
 const count=text.trim().split(/\s+/).filter(Boolean).length
 if(step===7&&count>partialCount){
  newWords+=count-partialCount
  if(held&&measure()){step++;show()}
 }
 partialCount=final?0:Math.max(count,partialCount)
}
const steps=[
 ['Ruheposition','Schau geradeaus. Halte den Kopf ruhig, entspanne den Mund und bleib kurz still.',1.8,'Kopf ruhig halten und geradeaus schauen.'],
 ['Nicken','Nicke langsam, schau etwas nach oben und wieder nach unten. Kehre zur Mitte zurück.',3.6,'Bitte etwas deutlicher auf und ab nicken.'],
 ['Kopf drehen','Schau langsam nach links, dann nach rechts und zurück zur Mitte.',4,'Drehe den Kopf in beide Richtungen.'],
 ['Kopf neigen','Neige den Kopf vorsichtig zu jeder Schulter und dann wieder zur Mitte.',3.6,'Neige den Kopf zu beiden Seiten.'],
 ['Seitlich bewegen','Schau geradeaus. Verschiebe den Kopf sanft nach links und rechts, ohne ihn zu drehen. Komm wieder zur Mitte.',4,'Bewege dich ein Stück zu beiden Seiten.'],
 ['Blick bewegen','Halte den Kopf ruhig. Schau nur mit den Augen nach links, rechts, oben und unten.',5,'Bewege die Augen waagerecht und senkrecht.'],
 null,
 ['Sprechen','Sprich in deiner normalen Lautstärke. „Heute bin ich im Studio. Wir sprechen über die drei Monde.“',6,'Keine Sprache erkannt. Prüfe das Mikrofon oder behalte die bisherigen Werte.'],
 ['Lachen','Lächle breit und lache dann hörbar. Öffne dabei ruhig den Mund.',4,'Bitte hörbar lachen und dabei lächeln.']
]
const eyeSteps=[
 ['Augen weit öffnen','Öffne beide Augen so weit, wie es angenehm ist. Schau dabei geradeaus.',2.2],
 ['Augen normal öffnen','Entspanne die Augen und schau wie beim normalen Gespräch. Du darfst blinzeln.',2.8],
 ['Augen schließen','Schließe beide Augen sanft für etwa drei Sekunden. Öffne sie danach wieder.',1.8]
]
const winkSteps=['linkes','rechtes'].map(side=>['Zwinkern · '+(side==='linkes'?'links':'rechts'),
 'Schau geradeaus. Schließe dein '+side+' Auge zweimal kurz. Lass das andere Auge entspannt offen.',3.5])
let winkMode=false
let phase=0,eyesOnly=false,refs=[]
const activeStep=()=>step===6?(winkMode?winkSteps:eyeSteps)[phase]:steps[step]
let step=-1,rows=[],draft,previous=0,elapsed=0,waiting=0,checkpoint,undo
export const calibrating=()=>step>=0&&step<steps.length
const pct=(items,f)=>items.slice().sort((a,b)=>a-b)[Math.floor((items.length-1)*f)]
export function gaze(c){
 const g=k=>c[k]||0
 return [g('eyeLookOutLeft')+g('eyeLookInRight')-g('eyeLookInLeft')-g('eyeLookOutRight'),
 (g('eyeLookUpLeft')+g('eyeLookUpRight')-g('eyeLookDownLeft')-g('eyeLookDownRight'))*.5]
}
function measure(){
 const q=(k,f=.9)=>pct(rows.map(r=>r[k]),f)
 const span=k=>q(k,.95)-q(k,.05)
 if(rows.length<10)return false
 if(step===0){
  const jitter=Math.max(...['pitch','yaw','roll'].map(span))
  if(span('slide')>.035||jitter>.095)return false
  draft.steady=clamp(.032+jitter*.5,.034,.075)
  draft.noise=clamp(q('rms',.85)*1.6,.003,.055)
 }else if(step<4){
  const k=['','pitch','yaw','roll'][step]
  if(span(k)<[0,.21,.36,.19][step]||q(k,.95)<.055||q(k,.05)>-.055)return false
  draft[k]=clamp([0,.52,.94,.52][step]/span(k),.92,1.12)
 }else if(step===4){
  if(span('slide')<.035||q('slide',.95)<.01||q('slide',.05)>-.01||span('yaw')>.5)return false
  draft.slide=clamp(.06/span('slide'),.23,.85)
 }else if(step===5){
  if(span('gx')<.15||span('gy')<.065)return false
  draft.eyeX=clamp(1.6/span('gx'),.55,3.8)
  draft.eyeY=clamp(1.5/span('gy'),1,6)
 }else if(step===6){
  if(winkMode){
   const key=phase?'Right':'Left',other=phase?'Left':'Right'
   const hits=rows.filter(r=>r[key]-r[other]>.12&&r[key]>.18&&r[other]<r[key]*.55)
   if(hits.length<2)return false
   const strength=pct(hits.map(r=>r[key]),.8)
   draft.winks={...draft.winks,[key]:clamp(strength*.62,.17,.4)}
   return true
  }
  const sides=['Left','Right']
  refs[phase]=Object.fromEntries(sides.map(side=>[side,reference(rows.map(r=>r[side]))]))
  if(phase===2){
   const eyes={}
   for(const side of sides){
    eyes[side]=fitEye(...refs.map(r=>r[side]))
    if(!eyes[side])return false
   }
   draft.eyes=eyes;draft.winks={}
  }
 }else if(step===7){
  const peak=q('rms',.95),quiet=q('rms',.15)
  const voiced=rows.filter(r=>r.speech>.45&&r.rms>.00015).length
  const audible=peak>Math.max(.0005,quiet*1.6)&&q('jaw',.95)>.018
  if(!newWords&&voiced<Math.max(3,rows.length*.06)&&!audible&&
     !(peak>draft.noise+.006&&q('jaw')>.044))return false
  // Keep the jaw setting if the face was occluded or the speaker barely opened their mouth.
  if(peak>.00015){
   draft.noise=Math.min(draft.noise,Math.max(.00005,quiet*1.35),peak*.35)
   draft.mic=clamp(.78/Math.sqrt(peak-draft.noise),1.25,28)
  }
  if(q('jaw',.95)>.025)draft.jaw=clamp(.65/q('jaw',.95),1.2,3.8)
  const correction=estimateSync(rows)
  if(correction!==null)draft.align=correction
  draft.syncMeasured=correction!==null
  draft.speechFit=true
  summary=newWords?'Sprache im Transkript erkannt.':'Sprache über das Mikrofon erkannt.'
 }else{
  const score=q('laugh',.97),smile=q('smile',.95)
  if(score<.12&&!(smile>.16&&q('jaw',.95)>.035&&q('rms',.95)>draft.noise))return false
  if(q('jaw',.95)>.04)draft.laughJaw=clamp(.83/q('jaw',.95),1,4)
  draft.laughFit=true
  if(smile>.16)draft.smile=clamp(.86/smile,1,2.5)
  if(score>.08)draft.laugh=clamp(score*.63,.12,.48)
 }
 return true
}
function show(){
 rows=[];elapsed=previous=0;waiting=performance.now()+(step===7?0:step===6?(phase===2?850:1450):850)
 newWords=0;held=false
 $('fitSkip').hidden=step!==7&&step!==8
 const done=step===steps.length
 $('fitStep').textContent=done?'Profil bereit':winkMode?'Zwinkern · '+(phase+1)+' von 2':step===6?(eyesOnly?'Augen':'Schritt 7 · Augen')+' · '+(phase+1)+' von 3':'Schritt '+(step+1)+' von '+steps.length
 $('fitName').textContent=character
 $('fitTitle').textContent=done?'Kalibrierung abgeschlossen':activeStep()[0]
 $('fitText').textContent=done?'Deine Einstellungen werden auf diesem Rechner gespeichert. Bilder und Ton werden dafür nicht gespeichert.':activeStep()[1]
 $('fitInfo').textContent=done?(eyesOnly?'Augenprofil bereit.':draft.syncMeasured?'Mundabgleich gemessen · '+draft.align+' ms':'Kein eindeutiger Zeitversatz. Bisheriger Abgleich bleibt erhalten.'):step===8?summary:step===7?'Jetzt sprechen …':'Gleich geht es los …'
 $('fitBar').value=done?1:0
 $('fitRetry').hidden=done;$('fitSave').hidden=!done
}
export function setupCalibration(savePose,restorePose,center){
 const box=$('fit')
 refresh=()=>{
  const saved=localStorage.getItem(key)
  $('fitReset').hidden=!saved||saved==='{}'
  $('persona').textContent=character+' · '+(profile.speechFit&&profile.laughFit?'Sprache und Lachen gespeichert':$('fitReset').hidden?'Standardwerte':'Eigene Einstellungen')
 }
 $('align').oninput=()=>{
  const v=+$('align').value
  $('alignLabel').textContent=(v>0?'+':'')+v+' ms'
  $('align').style.setProperty('--pct',(v+180)/3.6+'%')
 }
 for(const id of Object.keys(controls))$(id).addEventListener('input',()=>{
  if(restoring||!key)return
  profile[id]=+$(id).value
  persist(profile)
 })
 $('fitReset').onclick=()=>{
  if(!persist({}))return
  apply({});refresh();$('camInfo').textContent=character+' auf Standardwerte zurückgesetzt.'
 }
 function start(first,winks=false){
  if($('character').disabled)return
  const eyes=first===6
  if((!eyes&&!$('listen').classList.contains('live'))||(first!==7&&$('camLabel').textContent!=='Gesicht aktiv')||$('record').classList.contains('live')){
   $('camInfo').textContent=eyes?'Webcam mit C einschalten, auf „Gesicht aktiv“ warten und laufende Aufnahme stoppen.':first?'Mikrofon (M) aktivieren und laufende Aufnahme stoppen. Die Webcam ist optional.':'Zuerst Webcam (C) und Mikrofon (M) aktivieren. Eine laufende Aufnahme vorher stoppen.'
   return
  }
  phase=0;refs=[];eyesOnly=eyes;winkMode=winks
  checkpoint=savePose();undo=restorePose;draft={...profile,winks:{...profile.winks}}
  $('camOptions').hidden=true
  summary='';step=first;if(!first)center();show();box.showModal()
 }
 $('fitStart').onclick=()=>start(0)
 $('fitWink').onclick=()=>start(6,true)
 $('fitEyes').onclick=()=>start(6)
 $('fitSpeech').onclick=()=>start(7)
 $('fitSkip').onclick=()=>{
  if(step!==7&&step!==8)return
  summary='Bisherige Werte beibehalten.';step++;show()
 }
 $('fitRetry').onclick=()=>{if(!step)center();if(step===6&&held&&!winkMode){phase=0;refs=[]}show()}
 $('fitCancel').onclick=()=>box.close()
 $('fitSave').onclick=()=>{
  if(step!==steps.length)return
  if(!persist(draft)){$('fitInfo').textContent='Speichern fehlgeschlagen.';return}
  apply(draft)
  undo=null;refresh();box.close()
 }
 box.onclose=()=>{undo?.(checkpoint);step=-1;winkMode=false;rows=[];checkpoint=null;undo=null}
}
export function sampleFit(now,frame,signal){
 if(!calibrating()||now<waiting||held)return
 const tracked=!!frame
 if(step>=7&&signal.mic){
  // The audio clock must continue even when face tracking briefly drops out.
  frame={...(frame||{q:new T.Quaternion(),c:{},rest:{}}),time:now}
 }
 if(!frame||(!eyesOnly&&!signal.mic)){
  previous=0;$('fitInfo').textContent=!eyesOnly&&!signal.mic?'Mikrofon fehlt. Bitte abbrechen und neu verbinden.':'Gesicht gesucht · Messung pausiert'
  return
 }
 if(frame.time===previous)return
 if(previous)elapsed+=Math.min(.12,(frame.time-previous)/1000)
 previous=frame.time
 const {q,c,rest}=frame,e=new T.Euler().setFromQuaternion(q,'YXZ')
 const [gx,gy]=gaze(c)
 const delta=k=>Math.max(0,(c[k]||0)-(rest[k]||0))
 rows.push({time:now,tracked,baseline:signal.baseline,slide:frame.slide||0,pitch:e.x,yaw:e.y,roll:e.z,gx,gy,speech:signal.speech||0,rms:signal.rms,laugh:signal.laugh,
 Left:winkMode?lidValue(c,rest,'Left',profile):reading(c,'Left'),Right:winkMode?lidValue(c,rest,'Right',profile):reading(c,'Right'),jaw:delta('jawOpen'),smile:(delta('mouthSmileLeft')+delta('mouthSmileRight'))/2})
 const duration=activeStep()[2]
 $('fitBar').value=elapsed/duration
 const db=signal.rms>.00001?Math.round(20*Math.log10(signal.rms))+' dB':'kein Pegel'
 const info=step===7?(newWords?'Sprache erkannt':'Mikrofon')+' · '+db:'Messung läuft'
 $('fitInfo').textContent=info+' · '+Math.ceil(Math.max(0,duration-elapsed))+' s'
 if(elapsed<duration)return
 if(measure()){
  if(step===6&&phase<(winkMode?1:2))phase++
  else if(step===6&&eyesOnly)step=steps.length
  else step++
  show()
 }else if(step===6){
  held=true
  $('fitInfo').textContent=winkMode?'Zu wenig Unterschied. Bitte nur das genannte Auge kurz schließen und „Wiederholen“ wählen.':'Normal offen und geschlossen waren nicht klar unterscheidbar. Öffne die Augen und wiederhole die drei Messungen.'
 }
 else if(step>=7){
  held=true
  $('fitInfo').textContent=step===7?steps[7][3]:'Lachen nicht eindeutig erkannt. Wiederhole die Messung oder behalte deine bisherigen Werte.'
 }else{
  show();waiting=now+2000;$('fitInfo').textContent=steps[step][3]+' Neuer Versuch …'
  if(!step)$('calibrate').click()
 }
}

