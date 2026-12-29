export const concertParts=['Strophe','Refrain','Abflug'].map((name,i)=>({
 id:['onyx-verse','onyx-chorus','onyx-outro'][i],name,onyx:true,concert:true,duration:86400
}))
export function sections(duration,ranges,outro){
 const clips=[]
 let cursor=0
 function add(i,end){
  end=Math.min(duration,end)
  if(end<=cursor+.000001)return
  clips.push({id:concertParts[i].id,length:end-cursor,offset:0,speed:1,fade:0})
  cursor=end
 }
 for(const [a,b] of ranges){add(0,a);add(1,Math.min(outro,b))}
 add(0,outro);add(2,duration)
 return clips
}
export function readConcert(items){
 const ranges=[]
 let t=0,outro=Infinity,previous
 for(const c of items){
  if(c.id==='onyx-chorus'){
   if(previous===c.id)ranges.at(-1)[1]+=c.length
   else ranges.push([t,t+c.length])
  }
  if(c.id==='onyx-outro'&&previous!==c.id)outro=t
  previous=c.id;t+=c.length
 }
 return {ranges,outro:previous==='onyx-outro'?outro:Infinity,duration:t}
}
const clamp=x=>Math.min(1,Math.max(0,x))
const mean=a=>a.reduce((s,x)=>s+x,0)/Math.max(1,a.length)
const quant=(a,q)=>a.slice().sort((x,y)=>x-y)[Math.floor((a.length-1)*q)]||0

// Eight frequency bands at 8 kHz, pooled per half beat. Compare changes in
// spectral balance rather than matching the absolute loudness of two passages.
export function detectConcert(pcm,duration,beat,vocal){
 const step=beat(1)-beat(0)
 const period=step>0?1/step:.5
 const stride=Math.max(1,Math.ceil(duration/period/1100))
 const width=period*stride/2
 const frames=[],energy=[],voice=[],times=[]
 const lp=[75,145,260,440,730,1150,1800,2750].map(f=>1-Math.exp(-2*Math.PI*f/8000))
 const state=lp.map(()=>0)
 let start=0,lastVoice=0
 for(let k=0;start<pcm.length;k++){
  let t=(k+1)*width
  if(step>0)t+=((k+1)*stride/2-beat(t))*period
  const stop=Math.min(pcm.length,Math.max(start+1,Math.round(t*8000)))
  const band=lp.map(()=>0)
  let power=0
  for(let i=start;i<stop;i++){
   const x=pcm[i];power+=x*x
   let prev=0
   for(let j=0;j<lp.length;j++){
    state[j]+=(x-state[j])*lp[j]
    const v=state[j]-prev
    band[j]+=v*v;prev=state[j]
   }
  }
  times.push(start/8000)
  const log=band.map(v=>Math.log(1e-8+v/(stop-start)))
  const avg=mean(log)
  frames.push(log.map(v=>v-avg))
  energy.push(Math.log(1e-9+power/(stop-start)))
  let sung=0
  for(let s=start/8000;s<stop/8000;s+=.065){
   const f=vocal(s),amp=f?.energy??f?.rms??0
   sung=Math.max(sung,amp)
   if(amp>.012)lastVoice=s
  }
  voice.push(clamp(sung/.045))
  start=stop
 }
 const n=frames.length
 const flight=duration<16?duration:Math.max(duration-10,Math.min(duration-4.8,lastVoice?lastVoice+.25:duration-7.25))
 const low=quant(energy,.12),high=quant(energy,.92)
 if(n<36||high<-13||high-low<.03)return sections(duration,[],duration)
 const strength=energy.map(x=>clamp((x-low)/(high-low)))
 for(let j=0;j<lp.length;j++){
  const center=mean(frames.map(x=>x[j]))
  for(const x of frames)x[j]-=center
 }
 for(const x of frames){
  const norm=Math.sqrt(x.reduce((s,v)=>s+v*v,.01))
  for(let j=0;j<x.length;j++)x[j]/=norm
 }
 const span=Math.min(32,Math.max(12,Math.round(9/width)))
 const match=new Float32Array(n)
 // Rolling sums on the diagonals of the self-similarity matrix.
 for(let lag=Math.max(span+4,Math.round(15/width));lag<n-span;lag++){
  let sum=0
  const ring=new Float64Array(span)
  for(let i=0;i<n-lag;i++){
   const a=frames[i],b=frames[i+lag]
   let sim=0
   for(let j=0;j<a.length;j++)sim+=a[j]*b[j]
   sum+=sim-ring[i%span];ring[i%span]=sim
   if(i<span-1)continue
   const c=i-Math.floor(span/2)
   match[c]=Math.max(match[c],sum/span)
   match[c+lag]=Math.max(match[c+lag],sum/span)
  }
 }
 const score=Array.from(match,(m,i)=>{
  const left=Math.max(0,i-5)
  const avg=a=>mean(a.slice(left,i+6))
  return .54*m+.31*avg(strength)+.15*(lastVoice?avg(voice):.5)
 })
 const floor=quant(score,.52),top=quant(score,.94)
 const threshold=floor+.43*(top-floor)
 const ranges=[]
 for(let i=0;i<n;i++){
  if(score[i]<threshold||match[i]<.17)continue
  let j=i
  for(let k=i+1;k<n&&k-j<Math.max(3,Math.round(3/width));k++){
   if(score[k]>=threshold&&match[k]>.16)j=k
  }
  const pad=Math.floor(span*.34)
  const a=Math.max(0,i-pad),b=Math.min(n-1,j+pad)
  const from=Math.max(2,times[a]),to=Math.min(flight-1.6,times[b])
  if(to-from>=9&&j-i>=4&&(!lastVoice||mean(voice.slice(a,b))>.15)){
   const prev=ranges.at(-1)
   if(prev&&from-prev[1]<3.6)prev[1]=to
   else ranges.push([from,to])
  }
  i=j
 }
 return sections(duration,alignVocals(ranges,vocal),flight)
}

// Use a clean vocal entrance as a reference. A repeated phrase can start in
// continuous singing, where a volume threshold alone would catch the build-up.
export function alignVocals(ranges,vocal){
 if(ranges.length<2)return ranges
 const hz=44100/1024, frame=t=>Math.round(t*hz)
 const windows=ranges.map(([start,end])=>{
  const first=frame(Math.max(0,start-3))
  const values=Float32Array.from({length:frame(Math.min(end,start+20))-first},(_,i)=>{
   const f=vocal((first+i)/hz)
   return f?.energy??f?.rms??0
  })
  const gate=Math.max(.006,quant(Array.from(values),.82)*.15)
  let quiet=0,anchor=-1
  for(let i=0;i<values.length&&first+i<=frame(start+3);i++){
   if(values[i]<gate){quiet++;continue}
   if(quiet>=frame(.38)&&first+i>=frame(start-1)&&
      mean(values.subarray(i,i+frame(.22)))>gate){
    anchor=i;break
   }
   quiet=0
  }
  return {first,values,anchor}
 })
 function correlation(x,y,i,j,n){
  let a=0,b=0,aa=0,bb=0,ab=0
  for(let k=0;k<n;k++){
   const u=x[i+k],v=y[j+k]
   a+=u;b+=v;aa+=u*u;bb+=v*v;ab+=u*v
  }
  const norm=Math.sqrt(Math.max(0,(n*aa-a*a)*(n*bb-b*b)))
  return norm>1e-6?(n*ab-a*b)/norm:0
 }
 return ranges.map(([start,end],index)=>{
  const {first,values:y,anchor}=windows[index]
  let best=.58,aligned=start
  for(const [k,{values:x,anchor:i}] of windows.entries()){
   if(k===index||i<0)continue
   const n=Math.min(frame(11),x.length-i,frame(end-start-.5))
   if(n<frame(6))continue
   const from=frame(Math.max(start-2,index?ranges[index-1][1]+3.5:2))-first
   const to=Math.min(frame(start+8)-first,y.length-n)
   for(let j=from;j<=to;j++){
    const whole=correlation(x,y,i,j,n)
    if(whole<.55)continue
    const onset=correlation(x,y,i,j,frame(3.5))
    const score=.7*whole+.3*onset
    if(onset>.36&&score>best){
     best=score
     aligned=(first+(anchor>=0&&Math.abs(j-anchor)<frame(.12)?anchor:j))/hz
    }
   }
  }
  return [aligned,end]
 })
}

