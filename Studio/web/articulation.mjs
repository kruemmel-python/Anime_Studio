// Match the short-time bands measured on the isolated voice in voice.py.
const edges=[85,340,530,780,1150,1650,2400,3500,5000,8500]
const cap=x=>Math.min(1,Math.max(0,x))
function ramp(a,b,x){
 const t=cap((x-a)/(b-a))
 return t*t*(3-2*t)
}
export function audioBands(db,rate){
 const bin=f=>Math.min(db.length,Math.round(2*db.length*f/rate))
 const bands=edges.slice(1).map((end,i)=>{
  const lo=bin(edges[i]),hi=bin(end)
  let power=0
  for(let k=lo;k<hi;k++)power+=10**(db[k]/10)
  return Math.sqrt(power/Math.max(1,hi-lo))
 })
 const peak=Math.max(1e-9,...bands)
 return bands.map(v=>255*v/peak)
}

export function createArticulation(){
 let peak=0,last=0
 function reset(){peak=last=0}
 function sample(rms,bands,dt,noise,gain){
  // Track dynamics locally while respecting the calibrated microphone floor.
  const energy=Math.max(0,rms-noise)
  peak=Math.max(energy,peak*Math.exp(-dt/.75))
  const ref=Math.max(.002,.56/(gain*gain),peak)
  const relative=cap(energy/ref)
  const level=ramp(0,.15,relative)*Math.sqrt(relative)
  const attack=ramp(.12,.48,relative-last)
  last=relative
  if(!level)return {level:0,shape:'MBP',visemes:{}}
  const [low,lower,mid,upper,back,front,high,sh,ss]=bands
  const body=Math.max(mid,upper,back*.75)
  const bright=Math.max(front,high)
  const hiss=ramp(.48,1.65,Math.max(ss,sh)/Math.max(25,body,lower,low,bright*.65))
  const closed=ramp(.68,1,low/255)*(1-ramp(.085,.29,Math.max(lower,body,bright)/255))*(1-hiss)
  const seal=Math.max(closed,1-ramp(.065,.24,relative))
  const wide=ramp(.24,1.15,bright/Math.max(40,body,lower))
  const open=ramp(.28,1.2,body/Math.max(55,lower,low*.68))
  const rounded=(1-wide)*(1-ramp(.18,.85,Math.max(back,front,high)/Math.max(65,lower,mid,upper)))
  const round=rounded*(1-.79*open)
  const consonant=attack*.44*(1-hiss)
  const voiced=level*(1-seal)
  const vowel=voiced*(1-hiss-consonant)
  const frontVowel=(1-round)*wide
  const sibilant=ramp(.38,1.05,ss/Math.max(1,sh))
  const visemes={
   MBP:seal*ramp(0,.1,relative),AA:vowel*(1-round-frontVowel)*(.36+.51*open),
   E:vowel*frontVowel*open*.83,I:vowel*frontVowel*(1-open)*.79,
   O:vowel*round*(.36+.5*open),U:vowel*round*(1-open)*.54,
   SZ:voiced*hiss*sibilant,FV:voiced*hiss*(1-sibilant),
   TD:voiced*consonant*wide,KG:voiced*consonant*(1-wide),
   L:vowel*wide*(1-open)*ramp(.3,.9,back/255)*.22,
   // The vowel targets already move the mandible.
   jawOpen:vowel*(.035+.14*open+.065*round)
  }
  let shape='MBP'
  for(const key in visemes)if(visemes[key]>visemes[shape])shape=key
  return {level,shape,visemes}
 }
 return {sample,reset}
}
