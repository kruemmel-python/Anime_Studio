import assert from 'node:assert/strict'
import {planStory,storyAt,shotAt,lightingAt} from './web/director-plan.mjs'
const cues=planStory(100,[
 {time:10,text:'Damals waren wir glücklich.'},
 {time:31,text:'Sie schloss die Tür.'},
 {time:51,text:'Auf dem Stuhl liegt ein Pullover.'},
 {time:81,text:'Wir sehen uns wieder, endlich zusammen!'}
])
assert.deepEqual(cues.map(c=>c.story),['off','memory','off','departure','off','pullover','off','reunion','off'])
for(const duration of [0,.5,2,7,10,16,24,46,200,600,3600]){
 const plan=planStory(duration)
 assert.equal(plan[0].story,'off')
 assert.equal(plan.at(-1).story,'off')
 assert(plan.every((c,i)=>c.time>=0&&c.time<=duration&&(!i||c.time>plan[i-1].time)))
}
for(const story of ['memory','departure','pullover','reunion']){
 const cue=time=>storyAt({time,story,storyStart:10,storyEnd:16})
 assert.equal(cue(10).mix,0)
 assert.equal(cue(13).mix,1)
 assert.equal(cue(16).mix,0)
}
assert.equal(storyAt({story:'off',time:4}),null)
assert.equal(shotAt({camera:'manual'}),null)
assert.equal(shotAt({camera:'auto',shotVoice:0}).kind,'orbit')
assert.equal(shotAt({camera:'auto',shotEmotion:'sad'}).kind,'close')
for(const camera of ['auto','wide','medium','close','orbit']){
 for(let i=0;i<3200;i++){
  const input={camera,time:i/30,beat:i/15}
  const shot=shotAt(input)
  assert(shot.height>.2&&shot.height<3)
  assert(Math.abs(shot.angle)<.6)
  assert.deepEqual(shot,shotAt(input))
 }
}
for(const light of ['dawn','sunset']){
 const a=lightingAt({light,time:45,lightStart:45,lightEnd:65})
 const b=lightingAt({light,time:65,lightStart:45,lightEnd:65})
 assert.equal(a.sun,light==='dawn'?0:1)
 assert.equal(b.sun,1-a.sun)
}
console.log('Regie · Planung, Takt, Kamera und Licht OK')
