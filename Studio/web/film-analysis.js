import {feeling,clamp,markChoruses} from './film-score.mjs'
import {vocalFrame,musicBeat} from './vocals.js'
let serial=-50000
const pending=new Map()
studio.feedback(m=>{
 if(pending.has(m.scan)){
  const {resolve,reject,timer}=pending.get(m.scan)
  pending.delete(m.scan);clearTimeout(timer)
  if(m.failed)reject(Error(m.failed))
  else resolve(m)
 }
})
function recognize(samples){
 const scan=--serial,pcm=Int16Array.from(samples,v=>Math.round(clamp(v,-1,.99996)*32768))
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{pending.delete(scan);reject(Error('Sprachanalyse reagiert nicht'))},90000)
  pending.set(scan,{resolve,reject,timer})
  studio.audio({film:true,scan,pcm:pcm.buffer})
 })
}
export async function decode(blob,rate=16000){
 return new OfflineAudioContext(2,1,rate).decodeAudioData(await blob.arrayBuffer())
}
// Fixed-size blocks make scrubbing independent of the display frame rate.
export function features(audio){
 const rate=audio.sampleRate,a=audio.getChannelData(0),b=audio.numberOfChannels>1?audio.getChannelData(1):a
 const samples=Float32Array.from(a,(v,i)=>(v+b[i])*.5),step=Math.round(rate/30)
 const frames=[]
 let bass=0,prev=0,slow=0,lastPitch=0
 const lp=1-Math.exp(-2*Math.PI*160/rate)
 for(let i=0;i<samples.length;i+=step){
  let power=0,low=0,high=0
  for(let j=i;j<Math.min(i+step,samples.length);j++){
   const v=samples[j];bass+=lp*(v-bass);low+=bass*bass;power+=v*v;high+=(v-prev)**2;prev=v
  }
  const rms=Math.sqrt(power/step),energy=clamp(rms*4)
  const onset=clamp((energy-slow)*3.1)
  slow+=.23*(energy-slow)
  if(frames.length%2===0){
   let best=.43
   lastPitch=0
   if(rms>.009)for(let lag=Math.ceil(rate/620);lag<rate/72;lag+=2){
    let cross=0,den=0
    for(let k=i+lag;k<i+step&&k<samples.length;k+=4){
     const x=samples[k],y=samples[k-lag]
     cross+=x*y;den+=x*x+y*y
    }
    const corr=2*cross/(den+1e-8)
    if(corr>best){best=corr;lastPitch=rate/lag}
   }
  }
  frames.push([energy,clamp(7*Math.sqrt(low/step)),clamp(Math.sqrt(high/(power+.00001))*1.65),onset,lastPitch].map(v=>Math.round(v*1000)/1000))
 }
 return {samples,frames,rate:rate/step}
}
// A windowed bank of resonators for direct speech exports without isolated vocals.
export function spokenFrame(audio,t){
 const left=audio.getChannelData(0),right=audio.numberOfChannels>1?audio.getChannelData(1):left
 const from=Math.round(audio.sampleRate*t)-256,x=new Float32Array(512)
 let power=0
 for(let i=0;i<512;i++){
  const y=((left[from+i]||0)+(right[from+i]||0))*.5
  x[i]=y*(.5-.5*Math.cos(i*Math.PI/256));power+=y*y
 }
 const edges=[85,340,530,780,1150,1650,2400,3500,5000,8000]
 const values=edges.slice(1).map((hi,j)=>{
  let sum=0
  for(let k=0;k<8;k++){
   const hz=edges[j]+(hi-edges[j])*(k+.5)/8,c=2*Math.cos(2*Math.PI*hz/audio.sampleRate)
   let a=0,b=0
   for(let i=0;i<x.length;i++){const y=x[i]+c*a-b;b=a;a=y}
   sum+=Math.max(0,a*a+b*b-c*a*b)
  }
  return Math.sqrt(sum)
 })
 const peak=Math.max(1e-8,...values),rms=Math.sqrt(power/x.length)
 return {rms,energy:rms,bands:values.map(v=>255*v/peak)}
}
export function audioAt(data,t){
 const [energy,bass,brightness,onset,pitch]=data?.frames?.[Math.floor(t*data.rate)]||[0,0,0,0,0]
 return {energy,bass,brightness,onset,pitch}
}
function linesOf(lyrics,duration){
 const lines=lyrics.trim().split(/\n/).map(x=>x.trim()).filter(Boolean)
 return lines.map((line,i)=>{
  const stamp=/^\[?(\d+):(\d+(?:[.,]\d+)?)\]?\s*/.exec(line)
  return {time:stamp?Number(stamp[1])*60+Number(stamp[2].replace(',','.')):duration*i/lines.length,text:line.replace(stamp?.[0]||'','')}
 })
}
export async function analyseSong(blob,lyrics,progress,signal){
 const audio=await decode(blob),data=features(audio),duration=audio.duration
 const lines=linesOf(lyrics,duration),phrases=[]
 const bpm=(musicBeat(2)-musicBeat(0))*30
 const period=bpm>45?60/bpm:0
 const size=period?Math.max(4,Math.min(12,period*Math.max(4,Math.round(8/(period*4))*4))):8
 for(let time=0;time<duration;){
  signal.throwIfAborted()
  const end=Math.min(duration,time+size)
  progress(Math.round(100*time/duration))
  const result=await recognize(data.samples.subarray(Math.round(time*16000),Math.round(end*16000)))
  signal.throwIfAborted()
  const text=lines.length?lines.filter(l=>l.time>=time&&l.time<end).map(l=>l.text).join(' '):result.words.map(w=>w.word).join(' ')
  let level=0,voice=0,count=0
  for(let t=time;t<end;t+=.1){
   level+=audioAt(data,t).energy;voice+=clamp((vocalFrame(t)?.energy||0)*6);count++
  }
  phrases.push({time,text,level:level/count,voice:voice/count,scores:result.scores})
  time=end
 }
 const max=Math.max(.15,...phrases.map(p=>p.level)),min=Math.min(...phrases.map(p=>p.level))*.72
 for(const p of phrases){
  p.level=clamp((p.level-min)/Math.max(.06,max-min))
  p.emotion=feeling(p.text,p.scores,p.level)
 }
 return {frames:data.frames,rate:data.rate,phrases:markChoruses(phrases)}
}
