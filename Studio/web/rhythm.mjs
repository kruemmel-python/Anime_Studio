// Estimate pulse and local timing from 10 ms changes in bass and broadband energy.
export function beatGrid(audio){
 const rate=audio.sampleRate,left=audio.getChannelData(0),right=audio.numberOfChannels>1?audio.getChannelData(1):left
 const n=Math.floor(audio.length*100/rate)
 if(n<180)return null
 const attacks=new Float32Array(n)
 let low=0,lastBass=0,lastMix=0,avg=.01
 const alpha=1-Math.exp(-2*Math.PI*145/rate)
 for(let t=0,i=0;t<n;t++){
  let bass=0,mix=0
  const stop=Math.floor((t+1)*rate/100)
  for(;i<stop;i++){
   const x=(left[i]+right[i])*.5
   low+=alpha*(x-low)
   bass+=low*low;mix+=x*x
  }
  bass=Math.sqrt(bass);mix=Math.sqrt(mix)
  avg+=.04*(mix-avg)
  attacks[t]=Math.min(2,(Math.max(0,bass-lastBass)+.45*Math.max(0,mix-lastMix))/(.08+avg))
  lastMix=mix;lastBass=bass
 }
 const corr=new Float64Array(380)
 let norm=0
 for(const x of attacks)norm+=x*x
 if(norm<.0001)return null
 for(let d=34;d<Math.min(n/2,corr.length);d++){
  let sum=0
  for(let i=d;i<n;i++)sum+=attacks[i]*attacks[i-d]
  corr[d]=sum/norm
 }
 function score(d){
  const i=Math.floor(d),f=d-i
  return corr[i]*(1-f)+corr[i+1]*f
 }
 let period=50,best=0
 for(let p=37.5;p<=92;p+=.05){
  const quality=(score(p)+.65*score(2*p)+.4*score(3*p)+.3*score(4*p))*(1-.12*Math.abs(Math.log(p/52)))
  if(quality>best){best=quality;period=p}
 }
 if(best<.04)return null
 // Fit each eight-beat region to nearby onsets, then interpolate phase between regions.
 const offsets=[]
 let previous=0
 for(let center=0;center<n+8*period;center+=8*period){
  let top=-Infinity,phase=previous
  const radius=offsets.length?period*.23:period*.5
  for(let shift=-radius;shift<=radius;shift++){
   let total=0
   for(let b=-6;b<=6;b++){
    const i=Math.round(center+previous+shift+b*period)
    for(let k=-3;k<=3;k++)total+=(attacks[i+k]||0)*(4-Math.abs(k))*(7-Math.abs(b))
   }
   total-=Math.abs(shift)*.13
   if(total>top){top=total;phase=previous+shift}
  }
  offsets.push(phase);previous=phase
 }
 return {period,offsets}
}
export function beatAt(grid,time){
 const progress=time*100/grid.period
 const i=Math.max(0,Math.min(grid.offsets.length-2,Math.floor(progress/8)))
 const f=Math.max(0,Math.min(1,progress/8-i))
 return progress-(grid.offsets[i]*(1-f)+grid.offsets[i+1]*f)/grid.period
}

export function createMotion(){
 let bang=0,sway=0,metal=0,cuddle=0
 return function pose(dt,mode,strength,beat,energy){
  const gain=beat==null?0:strength*Math.min(1,Math.max(0,(energy-.002)*24))
  const blend=1-Math.exp(-dt*(gain>bang+sway+metal+cuddle?11:6))
  bang+=((mode==='rock'?gain:0)-bang)*blend
  metal+=((mode==='metal'?gain:0)-metal)*blend
  cuddle+=((mode==='cuddle'?gain:0)-cuddle)*blend
  sway+=((mode==='ballad'?gain:0)-sway)*blend
  const p=(beat??0)*Math.PI*2
  // A sharper downstroke, a broader recovery, and a slight sideways follow-through.
  const strike=.09+.31*Math.cos(p-.34)+.06*Math.cos(2*p-.35)
  const double=.045+.248*Math.cos(2*p-.32)+.038*Math.cos(4*p-.44)
  const slow=p/4
  // The nose traces a horizontal figure eight over eight beats.
  const loop=p/8
  return [
   bang*strike+metal*double+sway*(.035-.04*Math.cos(2*slow))+cuddle*.162*Math.sin(2*loop),
   (bang+metal)*.047*Math.sin(slow)+sway*.13*Math.sin(slow-.47)+cuddle*.33*Math.sin(loop),
   (bang+metal)*.055*Math.sin(slow+.56)+sway*.245*Math.sin(slow)+cuddle*.094*Math.sin(loop)
  ]
 }
}
