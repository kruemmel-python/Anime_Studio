import catalog from './motions/catalog.js'
const duration=id=>catalog.find(c=>c.id===id).duration
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const qDiff=(a,b)=>1-Math.min(1,Math.abs(a.reduce((s,x,i)=>s+x*b[i],0)))
const sample=(data,t)=>data.frames[clamp(Math.round(t*data.fps),0,data.frames.length-1)]
// Compare contacts and orientation in the source skeleton before retargeting.
// The right arm is controlled by the live microphone solver.
function posture(data,t){
 const f=sample(data,t),scale=data.bind.Hips[1]
 return {pose:f.pose,feet:f.feet.map(p=>p.map((x,i)=>(x-f.root[i])/scale)),
  height:f.root[1]/scale}
}
function mismatch(a,b){
 if(!a)return 0
 let cost=3*Math.abs(a.height-b.height)
 for(const name of ['Hips','Spine2','Head','LeftArm','LeftForeArm','LeftUpLeg','RightUpLeg']){
  cost+=qDiff(a.pose[name],b.pose[name])*(name==='LeftForeArm'?.45:1)
 }
 for(let i=0;i<2;i++)cost+=Math.hypot(...a.feet[i].map((x,j)=>x-b.feet[i][j]))
 return cost
}

export async function planSong(seconds,peaks,beat,vocal){
 if(!Number.isFinite(seconds)||seconds<=0||!peaks.length)throw Error('Die Wellenform ist noch nicht bereit.')
 const rate=beat(0)==null?null:beat(1)-beat(0)
 const period=rate>0?1/rate:.5
 function boundary(t){
  if(!rate)return t
  const n=Math.round(beat(t))
  for(let i=0;i<3;i++)t+=(n-beat(t))*period
  return t
 }
 const sorted=Array.from(peaks).sort((a,b)=>a-b)
 const level=p=>sorted[Math.floor(sorted.length*p)]
 const floor=level(.14),ceiling=level(.84)
 function section(from,to){
  let energy=0,sung=0,n=0,frames=0
  for(let t=from;t<to;t+=.05){
   energy+=peaks[Math.floor(t/seconds*peaks.length)]||0;n++
   const v=vocal(t)
   if(v){frames++;if(v.rms>.009)sung++}
  }
  return {power:clamp((energy/n-floor)/Math.max(.01,ceiling-floor),0,1),voice:frames?sung/frames:null}
 }
 // Choose complete phrases, with short step cycles between longer gestures.
 const clips=[],sources=new Map()
 let at=0,prior=null,x=0,z=0,lastDance=-1,phrase=0
 async function add(id,length,voice,full=false){
  if(clips.length>=1999)throw Error('Das Lied ist für 2000 Clips zu lang.')
  const d=duration(id)
  if(length<.00001)return
  if(!sources.has(id))sources.set(id,(await import('./motions/'+id+'.js')).default)
  const data=sources.get(id)
  const speed=full?d/length:Math.min(d/length,clamp(.5/period,.86,1.14))
  if(speed<.25||speed>3)throw Error('Tempo außerhalb des Clipbereichs.')
  const span=Math.min(d,speed*length)
  let offset=0,best=Infinity
  const room=Math.max(0,d-span)
  for(let j=0;j<=(room>.01?40:0);j++){
   const t=room*j/40,first=posture(data,t),end=posture(data,t+span)
   // Prefer both feet low at the cut and avoid an extended stride.
   // Avoid extended turns away from the audience during a vocal line.
   let away=0
   if(voice>.5)for(let k=0;k<=24;k++){
    const [qx,qy]=sample(data,t+k*span/24).pose.Head
    away+=Math.max(0,2*(qx*qx+qy*qy)-.88)
   }
   const score=.76*away+mismatch(prior,first)+.38*Math.abs(end.feet[0][1]-end.feet[1][1])+
    .25*Math.abs(end.feet[0][0]-end.feet[1][0])
   if(score<best){best=score;offset=t}
  }
  const fade=clips.length?Math.min(length*.46,clips.at(-1).length*.46,clamp(.32+best*.2,.36,.78)):0
  const dx=id==='clip7'?1.26:id==='clip10'?-1.26:0,dz=id==='clip15'?1.34:0
  clips.push({id,offset,speed,length,fade,show:{x,z,dx,dz,voice}})
  prior=posture(data,offset+span)
  at+=length;x+=dx;z+=dz
 }
 if(seconds>9){
  z=-1.34
  await add('clip15',boundary(2*period)<.57?1.04:boundary(2*period),.4,true)
 }
 while(seconds-at>.00001){
  const remaining=seconds-at
  if(remaining<=2.7){
   const {voice}=section(at,seconds)
   await add('clip2',remaining,voice==null?.55:voice>.14?1:.05)
   break
  }
  const to=Math.min(seconds,boundary(at+8*period))
  const {power,voice}=section(at,to)
  const singing=voice==null?phrase%3!==0:voice>.14
  const lift=singing?1:voice==null?.6:.08
  let id
  if(power<.13&&!singing)id=['clip2','clip9','clip5'][phrase%3]
  else if(singing&&(power<.58||phrase%3===1)&&clips.at(-1)?.id!=='clip13')id='clip13'
  else if(power>.68){
   const dances=[4,12,3]
   const pick=dances[phrase%3]===lastDance?dances[(phrase+1)%3]:dances[phrase%3]
   lastDance=pick;id='clip'+pick
  }else if(!singing&&power<.33)id=phrase%2?'clip2':'clip5'
  else id=lastDance===4?'clip12':'clip4'
  if(singing&&id==='clip4'&&phrase%3!==0)id='clip12'
  if(id==='clip4'||id==='clip12')lastDance=Number(id.slice(4))
  const beats=duration(id)>11&&remaining>16*period+2&&phrase%3!==0?16:8
  let length=Math.min(remaining,boundary(at+beats*period)-at)
  if(remaining-length<1.6)length=remaining
  else if(remaining-length<3.2&&remaining>5)length=remaining-2.6
  await add(id,length,lift)
  phrase++
  if(seconds-at>5&&phrase%2===0){
   const step=clamp(boundary(at+2*period)-at,.61,1.65)
   const next=section(at,at+step)
   const v=next.voice==null?lift:next.voice>.12?1:.1
   if(phrase%6===0&&next.power>.64&&!singing){
    await add('clip6',clamp(boundary(at+4*period)-at,1.68,2.65),v,true)
   }else if(phrase%4===0){
    await add('clip1',clamp(boundary(at+4*period)-at,1.42,2.8),v,true)
   }else{
    const first=phrase%8===2?'clip7':'clip10'
    await add(first,step,v,true)
    await add(first==='clip7'?'clip10':'clip7',clamp(boundary(at+2*period)-at,.61,1.65),v,true)
   }
  }
 }
 return clips
}
