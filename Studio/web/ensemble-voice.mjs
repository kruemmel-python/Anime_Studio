import {createArticulation} from './articulation.mjs'
const cap=x=>Math.max(0,Math.min(1,x))
const distance=(a,b)=>a.reduce((v,n,i)=>v+(n-b[i])**2,0)
const average=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k)

// Offline, local two-centroid estimate using temporally pooled spectral envelopes.
// Mixed harmonies cannot be unmixed by this classifier. Supply two dry takes
// for genuinely independent mouth motion, including simultaneous syllables.
export function classifyVoices(duration,frameAt){
 const bins=[],step=.125
 let phrase=null
 for(let t=0;t<duration;t+=step){
  const f=frameAt(t)
  if(!f?.bands?.length||!(f.rms>.0055||f.energy>.022))continue
  if(!phrase||t-phrase.end>.47||t-phrase.start>2.65){
   phrase={start:t,end:t,samples:0,features:Array(9).fill(0)};bins.push(phrase)
  }
  phrase.end=t+step
  const bands=phrase.features.map((_,i)=>Math.log1p(Math.max(0,f.bands[i]||0)))
  const total=bands.reduce((a,b)=>a+b,0)||1
  phrase.features=average(phrase.features,bands.map(v=>v/total),1/++phrase.samples)
 }
 const useful=bins.filter(b=>b.samples>=4)
 if(useful.length<2)return []
 let a=useful[0].features,b=a
 for(const x of useful)if(distance(x.features,a)>distance(b,a))b=x.features
 for(let n=0;n<10;n++){
  let na=0,nb=0,aa=a,bb=b
  for(const x of useful){
   if(distance(x.features,a)<=distance(x.features,b))aa=average(aa,x.features,1/++na)
   else bb=average(bb,x.features,1/++nb)
  }
  a=aa;b=bb
 }
 const sep=distance(a,b)
 if(sep<.0004)return []
 let last='first',previous=null
 for(const x of bins){
  const d=distance(x.features,a)-distance(x.features,b)
  x.who=x.samples<3||Math.abs(d)<sep*.09?last:d>0?'second':'first'
  if(previous&&x.start-previous.end<.12&&Math.abs(d)<sep*.66)x.who=last
  previous=x;last=x.who
 }
 return bins.map(({start,end,who})=>({start,end,who}))
}

export function assignVoice(plan,t,override='auto',swap=false){
 if(['first','second','both'].includes(override))return override
 if(!plan.length)return 'first'
 let i=0,j=plan.length
 while(i<j){const m=(i+j)>>1;if(plan[m].start<=t+.045)i=m+1;else j=m}
 const who=plan[Math.max(0,i-1)].who
 return swap?(who==='first'?'second':'first'):who
}

// Build a 50 Hz articulation timeline. No decoded samples leave the device.
export async function voiceTake(file){
 const rate=22050
 const ctx=new OfflineAudioContext(1,1,rate)
 const audio=await ctx.decodeAudioData(await file.arrayBuffer())
 const pcm=audio.getChannelData(0),hop=Math.round(rate/50)
 const coeff=[180,425,655,960,1350,2040,2970,4250,6100].map(hz=>2*Math.cos(2*Math.PI*hz/rate))
 const art=createArticulation(),frames=[]
 for(let i=0;i<pcm.length;i+=hop){
  let sum=0,peak=1e-8
  const q1=new Float32Array(9),q2=new Float32Array(9)
  for(let n=i;n<Math.min(pcm.length,i+hop);n++){
   const x=pcm[n];sum+=x*x
   for(let k=0;k<9;k++){
    const q=x+coeff[k]*q1[k]-q2[k]
    q2[k]=q1[k];q1[k]=q
   }
  }
  const bands=coeff.map((a,k)=>Math.sqrt(Math.max(0,q1[k]**2+q2[k]**2-a*q1[k]*q2[k])))
  peak=Math.max(peak,...bands)
  const rms=Math.sqrt(sum/hop),scaled=bands.map(x=>255*x/peak)
  const voice=art.sample(rms,scaled,.02,.004,3.8)
  frames.push({...voice,rms,energy:rms,bands:scaled})
  if(frames.length%800===0)await new Promise(r=>setTimeout(r,0))
 }
 return t=>frames[Math.floor(t*50)]||{level:0,visemes:{},rms:0,energy:0,bands:[]}
}
