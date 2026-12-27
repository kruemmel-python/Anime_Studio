import assert from 'node:assert/strict'
import {beatGrid,beatAt,createMotion} from './web/rhythm.mjs'
const sampleRate=8000
const pcm=new Float32Array(sampleRate*30)
const audio={sampleRate,length:pcm.length,numberOfChannels:1,getChannelData:()=>pcm}
assert.equal(beatGrid(audio),null)
// Synthetic impulses at 120 beats per minute. A seek must resolve to the same phase.
for(let i=800;i<pcm.length;i+=4000)pcm.fill(1,i,i+65)
const grid=beatGrid(audio)
assert.ok(Math.abs(6000/grid.period-120)<1)
for(const time of [24.1,10.1,3.1,24.1]){
 const beat=beatAt(grid,time)
 assert.ok(Math.abs(beat-Math.round(beat))<.08)
}
const motion=createMotion()
function held(mode,beat,energy=1){
 let pose
 for(let i=0;i<120;i++)pose=motion(1/60,mode,1,beat,energy)
 return pose
}
assert.ok(held('rock',0)[0]>.35)
assert.ok(held('rock',.5)[0]<-.1)
assert.ok(held('ballad',1)[2]>.2)
assert.ok(held('ballad',3)[2]<-.2)
assert.ok(held('ballad',3,0).every(v=>Math.abs(v)<.001))
assert.ok(held('off',0).every(v=>Math.abs(v)<.001))
console.log('PASS tempo, seek phase, headbang, sway, silence and off')
const peaks=mode=>{
 const points=Array.from({length:201},(_,i)=>held(mode,i/100)[0])
 return points.slice(1,-1).filter((v,i)=>v>points[i]&&v>points[i+2]).length
}
assert.equal(peaks('metal'),2*peaks('rock'))
for(const beat of [0,4,8])assert.ok(held('cuddle',beat).every(v=>Math.abs(v)<.001))
assert.ok(held('cuddle',2)[1]>.3&&held('cuddle',6)[1]<-.3)
assert.ok(held('cuddle',1)[0]>.15&&held('cuddle',3)[0]<-.15)
console.log('PASS double-time metal and both loops of the figure eight')
