import assert from 'node:assert/strict'
import * as T from 'three'
import {setupCalibration,sampleFit,profile} from './web/calibration.js'
import {lidValue,fitEye} from './web/eyelids.js'
import {makeBlink} from './web/blink.mjs'
const nodes={}
const $=id=>nodes[id]??={style:{setProperty(){}},addEventListener(){},dispatchEvent(){},classList:{contains:()=>false},showModal(){this.open=true},close(){this.open=false;this.onclose()}}
globalThis.document={getElementById:$}
let saved
globalThis.localStorage={getItem:()=>saved,setItem:(key,s)=>saved=s,removeItem:()=>saved=null}
$('camLabel').textContent='Gesicht aktiv'
setupCalibration(()=>null,()=>{},()=>{})
profile.mic=4.5
let t=performance.now()+3000
const wide={eyeBlinkLeft:.11,eyeBlinkRight:.52,gapLeft:.25,gapRight:.19}
const normal={eyeBlinkLeft:.68,eyeBlinkRight:.91,gapLeft:.14,gapRight:.11}
const closed={eyeBlinkLeft:.97,eyeBlinkRight:.93,gapLeft:.04,gapRight:.035}
function run(c){
 const title=$('fitTitle').textContent
 for(let i=0;i<110&&title===$('fitTitle').textContent;i++){
  t+=40
  sampleFit(t,{time:t,q:new T.Quaternion(),c:i===30?closed:c,rest:normal},{mic:false,rms:0})
 }
}
$('fitEyes').onclick()
assert.equal($('fit').open,true)
run(wide);run(normal);run(closed)
assert.equal($('fitTitle').textContent,'Kalibrierung abgeschlossen')
$('fitSave').onclick()
assert.equal(JSON.parse(saved).mic,4.5)
const pair=makeBlink()
function check(c){return pair(t+=40,...['Left','Right'].map(s=>lidValue(c,{},s,profile)))}
assert.deepEqual(check(wide),[0,0])
assert.deepEqual(check(normal),[0,0])
assert.deepEqual(check({...normal,eyeBlinkLeft:.705,gapRight:.105}),[0,0])
assert.deepEqual(check(closed),[1,1])
assert.deepEqual(check(normal),[0,0])
for(let i=0;i<5;i++)check({...normal,gapRight:.035})
assert.deepEqual(check({...normal,gapRight:.035}),[0,1])
assert.equal(fitEye({score:.4},{score:.5},{score:.501}),null)
$('fitEyes').onclick()
run(normal);run(normal);run(normal)
assert.match($('fitInfo').textContent,/unterscheidbar/)
$('fitCancel').onclick()
assert.deepEqual(profile.eyes,JSON.parse(saved).eyes)
$('fitReset').onclick()
assert.equal(profile.eyes,undefined)
console.log('PASS camera only, relaxed asymmetric eyes, saturated blink score, closure, wink, invalid measurement, preservation, reset')
