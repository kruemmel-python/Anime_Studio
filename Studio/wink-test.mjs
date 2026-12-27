import assert from 'node:assert/strict'
import * as T from 'three'
import {setupCalibration,sampleFit,profile} from './web/calibration.js'
import {makeBlink} from './web/blink.mjs'
const nodes={}
const $=id=>nodes[id]??={style:{setProperty(){}},addEventListener(){},dispatchEvent(){},classList:{contains:()=>false},showModal(){this.open=true},close(){this.open=false;this.onclose()}}
globalThis.document={getElementById:$}
globalThis.localStorage={getItem:()=>null,setItem:()=>{}}
$('camLabel').textContent='Gesicht aktiv'
setupCalibration(()=>null,()=>{},()=>{})
$('fitWink').onclick()
let t=performance.now()+2500
for(const side of ['Left','Right']){
 const initial=$('fitTitle').textContent
 for(let i=0;i<110&&initial===$('fitTitle').textContent;i++){
  const c={eyeBlinkLeft:.085,eyeBlinkRight:.085}
  if(i%40<6)c['eyeBlink'+side]=side==='Left'?.155:.36
  t+=40
  sampleFit(t,{time:t,q:new T.Quaternion(),c,rest:{}},{mic:false,rms:0})
 }
}
assert.equal($('fitTitle').textContent,'Kalibrierung abgeschlossen')
$('fitSave').onclick()
assert.ok(profile.winks.Left<profile.winks.Right)
for(const flip of [false,true]){
 const f=makeBlink()
 const wink=flip?[0,1]:[1,0]
 const read=(ms,a,b,fit)=>flip?f(ms,b,a,fit):f(ms,a,b,fit)
 assert.deepEqual(read(0,.57,.18),[.18,.18])
 assert.deepEqual(read(0,.57,.18),[.18,.18])
 assert.deepEqual(read(33,.55,.17),wink)
 assert.deepEqual(read(66,0,0),[0,0])
 for(const frame of [[99,.93,.01],[132,.98,.85],[165,.73,.85],[198,.01,.68],[231,.01,.04],[264,0,0]]){
  const [a,b]=read(...frame)
  assert.equal(a,b)
 }
 read(300,.28,.05,{Left:.17,Right:.17})
 assert.deepEqual(read(333,.28,.05,{Left:.17,Right:.17}),wink)
}
console.log('PASS asymmetric calibration, weak winks, both directions, duplicate frames and ordinary blinks',profile.winks)
