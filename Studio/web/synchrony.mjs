// Positive lag means the face observation reached the renderer after the sound.
// Compare on the render clock, ignoring dropped frames and nearly constant signals.
export function estimateSync(rows){
 const data=rows.filter(r=>r.tracked)
 if(data.length<45||data.at(-1).time-data[0].time<2000)return null
 const scores=[]
 for(let ms=-160;ms<=240;ms+=10){
  let j=0,n=0,x=0,y=0,xx=0,yy=0,xy=0
  for(const r of data){
   const t=r.time-ms
   while(j+1<rows.length&&rows[j+1].time<=t)j++
   const a=rows[j],b=rows[j+1]
   if(!b||a.time>t||b.time-a.time>100)continue
   const v=Math.sqrt(a.rms+(b.rms-a.rms)*(t-a.time)/(b.time-a.time)),u=r.jaw
   n++;x+=u;y+=v;xx+=u*u;yy+=v*v;xy+=u*v
  }
  const vx=xx/n-(x/n)**2,vy=yy/n-(y/n)**2
  if(n<40||vx<.00015||vy<.00004)continue
  scores.push({ms,score:(xy/n-x*y/n/n)/Math.sqrt(vx*vy)})
 }
 scores.sort((a,b)=>b.score-a.score)
 const best=scores[0]
 if(!best||best.score<.44||best.ms===-160||best.ms===240||
    scores.some(p=>Math.abs(p.ms-best.ms)>=90&&p.score>best.score-.045))return null
 const delays=data.map(r=>r.baseline||0).sort((a,b)=>a-b)
 return Math.max(-180,Math.min(180,Math.round((best.ms-delays[Math.floor(delays.length/2)])/5)*5))
}
export function delayed(queue,now,delay,value){
 queue.push({time:now,value})
 const target=now-delay
 while(queue.length>1&&queue[1].time<=target)queue.shift()
 return queue[0].value
}

