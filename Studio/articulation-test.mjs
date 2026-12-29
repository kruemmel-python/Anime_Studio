import assert from 'node:assert/strict'
import {audioBands,createArticulation} from './web/articulation.mjs'
const engine=createArticulation()
const aa=[110,45,255,170,90,35,20,10,5]
const inputs={
 AA:aa,I:[180,255,12,8,90,240,255,5,4],
 O:[150,255,160,40,5,8,8,5,5],
 U:[140,255,15,20,5,3,2,1,1],
 SZ:[3,4,8,4,4,6,9,180,255],
 FV:[3,4,8,4,4,6,9,255,9],
 MBP:[255,15,10,12,8,4,8,3,2]
}
for(const fps of [24,30,60,120]){
 for(const [key,bands] of Object.entries(inputs)){
  engine.reset()
  let out
  for(let i=0;i<fps;i++)out=engine.sample(.14,bands,1/fps,.009,2.8)
  assert.equal(out.shape,key)
  for(const v of Object.values(out.visemes))assert(v>=0&&v<=1)
  if(key==='MBP')assert.equal(out.visemes.jawOpen,0)
 }
 assert.equal(engine.sample(.007,aa,1/fps,.009,2.8).level,0)
}
const db=new Float32Array(512).fill(-Infinity)
assert.deepEqual(audioBands(db,48000),Array(9).fill(0))
db[14]=-12
assert.equal(audioBands(db,48000)[2],255)
engine.reset()
engine.sample(.3,aa,.02,.009,2.8)
assert(engine.sample(.11,aa,.02,.009,2.8).level<.7)
console.log('PASS articulation')
