import assert from 'node:assert/strict'
import * as T from 'three'
import {selectProfile,setupCalibration,sampleFit,profile} from './web/calibration.js'
import {estimateSync,delayed} from './web/synchrony.mjs'
const store=new Map([['micTrim','25']])
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}
const nodes={}
const $=id=>nodes[id]??=Object.assign(new EventTarget(),{style:{setProperty(){}},classList:{contains:()=>id==='listen'},showModal(){},close(){this.onclose()}})
globalThis.document={getElementById:$}
setupCalibration(()=>null,()=>{},()=>{})
selectProfile()
assert.equal(+$('syncOffset').value,25)
const wave=t=>.25+.11*Math.sin(t*.023)+.06*Math.cos(t*.052)+.04*Math.sin(t*.0077)
for(const lag of [-80,100]){
 const rows=Array.from({length:300},(_,j)=>({time:20*j,tracked:true,rms:wave(20*j)**2,jaw:wave(20*j-lag),baseline:20}))
 assert.equal(estimateSync(rows),lag-20)
 assert.equal(estimateSync(rows.map(r=>({...r,jaw:.1}))),null)
}
const q=[]
assert.deepEqual([0,20,40,60].map(t=>delayed(q,t,40,t)),[0,0,0,20])
selectProfile('lion','Löwe')
$('fitSpeech').onclick()
let t=performance.now()+1200
for(let i=0;i<320&&$('fitTitle').textContent==='Sprechen';i++){
 t+=20
 sampleFit(t,{time:t,q:new T.Quaternion(),rest:{},c:{jawOpen:wave(t-100)}},{mic:true,rms:wave(t)**2,baseline:20,speech:.9,laugh:0})
}
assert.equal($('fitTitle').textContent,'Lachen')
t+=1000
for(let i=0;i<220&&$('fitTitle').textContent==='Lachen';i++){
 t+=20
 sampleFit(t,{time:t,q:new T.Quaternion(),rest:{},c:{jawOpen:.45,mouthSmileLeft:.8,mouthSmileRight:.8}},{mic:true,rms:.1,speech:.2,laugh:.62})
}
$('fitSave').onclick()
assert.equal(profile.align,80)
assert(profile.laughFit&&profile.laughJaw>1)
$('power').value=83;$('power').dispatchEvent(new Event('input'))
selectProfile('zombie','Zombie')
assert.equal(+$('power').value,75)
assert(!profile.laughFit)
$('align').value=-65;$('align').dispatchEvent(new Event('input'))
selectProfile('lion','Löwe')
assert.equal(profile.power,83);assert.equal(profile.align,80)
$('fitReset').onclick()
selectProfile('zombie','Zombie')
assert.equal(profile.align,-65)
selectProfile()
assert.equal(profile.syncOffset,25)
console.log('PASS profile isolation, speech/laugh fit, reset, legacy settings and signed sync')
