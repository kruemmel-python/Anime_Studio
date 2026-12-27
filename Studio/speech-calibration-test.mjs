import assert from 'node:assert/strict'
import {setupCalibration,sampleFit,heardWords,profile} from './web/calibration.js'
const nodes={}
const $=id=>nodes[id]??={style:{setProperty(){}},addEventListener(){},dispatchEvent(){},classList:{contains:()=>id==='listen'},showModal(){this.open=true},close(){this.open=false;this.onclose()}}
globalThis.document={getElementById:$}
globalThis.localStorage={getItem:()=>null,setItem:()=>{}}
setupCalibration(()=>null,()=>{},()=>{})
let t=performance.now()+2000
function run(rms,speech=0){
 for(let i=0;i<158;i++)sampleFit(t+=40,null,{mic:true,rms,speech,laugh:0})
}
heardWords('alter satz aus dem transkript',false)
$('fitSpeech').onclick()
heardWords('alter satz aus dem transkript',true)
run(0)
assert.equal($('fitTitle').textContent,'Sprechen')
assert.match($('fitInfo').textContent,/Keine Sprache/)
$('fitRetry').onclick()
heardWords('heute bin ich im studio wir sprechen über die drei mode',true)
run(.002)
assert.equal($('fitTitle').textContent,'Lachen')
$('fitSkip').onclick()
$('fitSave').onclick()
assert.ok(profile.noise<.002)
assert.equal(profile.jaw,1.85)
$('fitSpeech').onclick()
run(.003,.8)
assert.equal($('fitTitle').textContent,'Lachen')
$('fitCancel').onclick()
$('fitSpeech').onclick()
run(.002)
assert.equal($('fitTitle').textContent,'Sprechen')
heardWords('späte Erkennung',true)
assert.equal($('fitTitle').textContent,'Lachen')
console.log('PASS stale words, silence, quiet speech, missing face, audio classifier, skip, delayed transcript')
