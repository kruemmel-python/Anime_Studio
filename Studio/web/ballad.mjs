// Stand performance. Each editable gesture has a 12 second source clock.
// Both ends share a neutral pose, so reordering whole phrases needs no reset.
const gestures=[
 // id, label, right and left wrist, gaze, pitch, lean, light, distance
 ['still','Innehalten','rest','rest',0,.32,.08,.04,2.1],
 ['bed','Blick zum Bett','soft','rest',-1,.38,.07,.17,4.05],
 ['chair','Blick zum Stuhl','rest','soft',1,.29,.04,.2,3.8],
 ['close','Hand am Herzen','heart','rest',0,.14,.075,.36,2.32],
 ['soft','Leise Geste','rest','low',0,.06,.02,.29,2.7],
 ['open','Öffnen','open','soft',0,-.07,-.04,.62,3.36],
 ['wide','Weite Geste','open','wide',0,-.14,-.06,.93,3.96],
 ['rise','Höhepunkt','high','open',0,-.21,-.08,1,4.15],
 ['heart','Ausklang','heart','soft',0,.27,.11,.08,2.18]
]
export const balladParts=gestures.map(([key,label,right,left,gaze,pitch,lean,light,distance])=>({
 id:'ballad-'+key,name:'Ballade · '+label,duration:12,start:0,solo:true,
 ballad:{right,left,gaze,pitch,lean,light,distance}
}))
const clamp=x=>Math.min(1,Math.max(0,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const finite=v=>Number.isFinite(v)?v:0

// Pick phrase boundaries on the music grid, favouring short vocal rests.
export function planBallad(duration,peaks,beatAt,voiceAt){
 if(!Number.isFinite(duration)||duration<=0)throw Error('Bitte zuerst einen Song laden.')
 const hz=10,n=Math.ceil(duration*hz)
 const vocal=new Float32Array(n),music=new Float32Array(n)
 for(let i=0;i<n;i++){
  const f=voiceAt(i/hz)
  vocal[i]=Math.max(0,finite(f?.rms),finite(f?.energy)*.28)
  const from=Math.floor(i*peaks.length/(hz*duration)),to=Math.ceil((i+1)*peaks.length/(hz*duration))
  for(let j=from;j<Math.min(to,peaks.length);j++)music[i]=Math.max(music[i],finite(peaks[j]))
 }
 function normalize(data){
  const sorted=data.slice().sort(),ref=sorted[Math.floor(.94*n)]||sorted[n-1]||1
  for(let i=0;i<n;i++)data[i]=clamp(data[i]/ref)
 }
 normalize(vocal);normalize(music)
 function average(data,start,end){
  const a=Math.max(0,Math.round(start*hz)),b=Math.min(n,Math.round(end*hz))
  let sum=0
  for(let i=a;i<b;i++)sum+=data[i]
  return sum/Math.max(1,b-a)
 }
 const first=beatAt(0),last=beatAt(Math.min(8,duration))
 const rate=first!=null&&last!=null?(last-first)/Math.min(8,duration):0
 const grid=rate>.5&&rate<5
 const beats=grid?Math.max(8,Math.round(rate*12/4)*4):0
 const span=grid?beats/rate:12
 const sections=[]
 let start=0
 while(start<duration){
  if(sections.length>=4000)throw Error('Diese Aufnahme ist für die Zeitleiste zu lang.')
  let end=duration,best=Infinity
  if(duration-start>span+5){
   for(let delta=-2;delta<=2;delta++){
    let t=start+span+delta
    if(grid){
     const beat=Math.round(beatAt(start)/4)*4+beats+4*delta
     t=start+(beat-beatAt(start))/rate
     for(let k=0;k<3;k++)t+=(beat-beatAt(t))/rate
    }
    if(t-start<Math.max(6,span*.64)||t-start>span*1.36||duration-t<5)continue
    const cost=average(vocal,t-.33,t+.33)+.12*Math.abs(delta)+.09*average(music,t-.3,t+.3)
    if(cost<best){best=cost;end=t}
   }
   if(end===duration)end=start+span
  }
  const voice=average(vocal,start,end),level=average(music,start,end)
  sections.push({length:end-start,voice,power:.57*voice+.43*level})
  start=end
 }
 const sorted=sections.map(p=>p.power).sort((a,b)=>a-b)
 const low=sorted[0],range=Math.max(.15,sorted.at(-1)-low)
 let previous='',look=0,strong=0,quiet=0
 return sections.map(({length,voice,power},i)=>{
  const energy=(power-low)/range
  let key
  if(i===sections.length-1&&i>0&&energy<.73)key='heart'
  else if(i===0&&energy<.48)key='still'
  else if(energy>.74&&power>.2)key=['wide','rise','open'][strong++%3]
  else if(voice<.055||energy<.24)key=['bed','chair','still'][look++%3]
  else if(energy>.51)key=previous==='open'?'close':'open'
  else key=['soft','close','chair','bed'][quiet++%4]
  if(previous===key)key=key==='soft'?'close':'soft'
  previous=key
  return {id:'ballad-'+key,length,offset:0,speed:Math.min(3,12/length),fade:0}
 })
}

// All live parameters depend only on the song clock. Seeking and splitting
// clips retain the beat, while changing clip speed retimes just the gesture.
export function balladPose(style,sourceTime,t,beat){
 const u=clamp(sourceTime/12)
 const envelope=x=>smooth(x/.39)*smooth((1-x)/.37)
 const k=envelope(u),gaze=style.gaze*k
 const intensity=.34+(style.light-.34)*k
 const phase=Number.isFinite(beat)?beat:t*1.6
 const caress=Math.sin(phase*Math.PI*.25)
 return {
  style,k,beat:phase*Math.PI,bend:.014+.024*intensity*k,
  yaw:.6*gaze+.075*caress*(1-k*.7),lean:.025+(style.lean-.025)*k,
  focus:gaze,eye:style.gaze*envelope(u+.017),pitch:.04+(style.pitch-.04)*k,
  look:.06*Math.sin(t*.84)*(1-k),flare:intensity,quiet:.82*(1-intensity),
  distance:3.14+(style.distance-3.14)*k,follow:1+.83*gaze,
  angle:.155*Math.sin(t*.16)+.16*gaze
 }
}
