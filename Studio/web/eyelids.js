// Calibrate each eye in camera space, before mirroring or pairing blinks.
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
export function eyePoints(points){
 if(!points?.[386])return null
 return [362,263,386,374,385,380,387,373,33,133,159,145,160,144,158,153,13,14,291,61,334,105,386,159,425,205,263,33,327,98,1].map(i=>points[i])
}
export function addAperture(c,points,aspect){
 if(!points)return
 const distance=(i,j)=>Math.hypot((points[i].x-points[j].x)*aspect,points[i].y-points[j].y,(points[i].z-points[j].z)*aspect)
 for(const [side,i] of [['Left',0],['Right',8]]){
  const width=distance(i,i+1)
  if(width>.001)c['gap'+side]=(distance(i+2,i+3)+distance(i+4,i+5)+distance(i+6,i+7))/(3*width)
 }
}
export function reading(c,side){
 return {score:(c['eyeBlink'+side]||0)-.25*(c['eyeWide'+side]||0),gap:-c['gap'+side],squint:c['eyeSquint'+side]||0}
}
function median(rows,k){
 const a=rows.map(r=>r[k]).filter(Number.isFinite).sort((a,b)=>a-b)
 return a[Math.floor(a.length/2)]
}
export function reference(rows){
 return {score:median(rows,'score'),gap:median(rows,'gap'),squint:median(rows,'squint')}
}
export function fitEye(wide,normal,closed){
 const channels={}
 for(const [key,min] of [['score',.045],['gap',.014]]){
  const a=wide[key],b=normal[key],c=closed[key]
  if(![a,b,c].every(Number.isFinite)||c-b<min||a>b+min)continue
  channels[key]={wide:a,normal:b,closed:c}
 }
 return Object.keys(channels).length?{channels,squint:normal.squint}:null
}
export function lidValue(c,rest,side,profile){
 const measured=reading(c,side),fit=profile.eyes?.[side]
 let sum=0,total=0
 for(const [key,{wide,normal,closed}] of Object.entries(fit?.channels||{})){
  if(!Number.isFinite(measured[key]))continue
  const range=closed-normal
  const dead=clamp(.12+.08*(normal-wide)/range,.12,.32)
  const fraction=(measured[key]-normal)/range
  const t=clamp((fraction-dead)/(.84-dead),0,1)
  const weight=key==='score'?1.25:1
  sum+=weight*t*t*(3-2*t);total+=weight
 }
 if(total)return sum/total
 const k='eyeBlink'+side,base=rest[k]||0
 const width=Math.max(.06,(side==='Left'?profile.blinkL:profile.blinkR)*(1-base))
 const t=clamp(((c[k]||0)-base-Math.min(.045,width*.25))/(width*.8),0,1)
 return t*t*(3-2*t)
}


// Additional samples from the same face mesh as the eyelids. Express lengths
// relative to eye separation, so moving towards the camera does not smile.
export function measureRegions(c,points,aspect){
 if(!points?.[30])return
 const distance=(i,j)=>Math.hypot((points[i].x-points[j].x)*aspect,points[i].y-points[j].y,(points[i].z-points[j].z)*aspect)
 const width=distance(0,9)
 if(width<.01)return
 c.meshOpen=distance(16,17)/width
 c.meshWidth=distance(18,19)/width
 for(const [side,i] of [['Left',0],['Right',1]]){
  c['meshCorner'+side]=distance(18+i,i?9:0)/width
  c['meshBrow'+side]=distance(20+i,22+i)/width
  c['meshCheek'+side]=distance(24+i,26+i)/width
  c['meshNose'+side]=distance(28+i,30)/width
 }
}
export function mergeRegions(c,rest){
 if(!Number.isFinite(rest.meshOpen)||!Number.isFinite(c.meshOpen))return
 function merge(channel,sample,scale,amount){
  const value=(c[sample]-rest[sample])*scale
  if(!Number.isFinite(value))return
  const base=rest[channel]||0,signal=Math.max(0,(c[channel]||0)-base)
  const measured= Math.min(1,Math.max(0,value-.045))
  c[channel]=Math.min(1,(c[channel]||0)+amount*Math.max(0,measured-signal))
 }
 merge('jawOpen','meshOpen',3.3,.52)
 for(const side of ['Left','Right']){
  merge('mouthSmile'+side,'meshCorner'+side,-8,.45)
  merge('mouthFrown'+side,'meshCorner'+side,7,.25)
  merge('mouthStretch'+side,'meshWidth',4,.3)
  merge('browOuterUp'+side,'meshBrow'+side,11,.52)
  merge('browDown'+side,'meshBrow'+side,-10,.4)
  merge('cheekSquint'+side,'meshCheek'+side,-9,.32)
  merge('noseSneer'+side,'meshNose'+side,12,.32)
 }
}

