// Camera and edit decisions depend on the song clock, never on requestAnimationFrame.
export const clamp=(n,lo=0,hi=1)=>Math.min(hi,Math.max(lo,n))
export const smooth=x=>clamp(x)**2*(3-2*clamp(x))
export const lerp=(a,b,u)=>a+(b-a)*u
export const finite=(v,f=0)=>Number.isFinite(v)?v:f
const emotional=new Set(['sad','despair','longing'])
const groups=[
 ['pullover',/pulli|pullover|kleid|sweater|kissen|pillow|stuhl|chair|bett|bedroom|schal|scarf|jacke|jacket/iu],
 ['departure',/verlass|gehst|fortge|zurücklass|abschied|tür|verlor|bleibst nicht|zerbr|betrug|trenn|vorbei|verließ|allein|goodbye|left me|walk away|walked away|leav(e|ing)|gone|without you|door|lost you|alone|farewell/iu],
 ['reunion',/kehrst|wieder da|wiederseh|wieder bei|zurückkomm|komm zurück|zusammen|versöhn|umarm|come back|reunit|home again|together|embrace|return|hold me/iu],
 ['memory',/erinner|früher|damals|gestern|träum|traum|glück|küss|kuss|vermiss|sehnsucht|memory|memories|used to|remember|yesterday|dream|kiss|miss you|back then|once upon/iu]
]
export function planStory(duration,phrases=[]){
 const length=Math.max(0,finite(duration))
 if(length<3)return [{time:0,story:'off'}]
 const cues=[{time:0,story:'off'}]
 let priorEnd=-1,last=''
 function insert(at,kind,span){
  const time=clamp(at,0,length)
  const end=Math.min(length-.45,time+span)
  if(time<priorEnd+Math.min(3,length*.035)||end-time<2.1)return
  cues.push({time,story:kind},{time:end,story:'off'})
  priorEnd=end;last=kind
 }
 const sorted=Array.isArray(phrases)?phrases.slice().filter(p=>p&&Number.isFinite(p.time??p.start)).sort((a,b)=>(a.time??a.start)-(b.time??b.start)):[]
 for(const p of sorted){
  const kind=groups.find(([,pattern])=>pattern.test(String(p.text||'')))?.[0]
  if(!kind)continue
  const time=p.time??p.start
  if(kind===last&&time-priorEnd<22)continue
  insert(time-.28,kind,clamp(finite(p.end,time+6)-time+1.15,4,10))
 }
 if(cues.length===1){
  const finale=sorted.at(-1)?.emotion==='joy'?'reunion':'pullover'
  const acts=length<11?['memory']:length<25?['memory','departure']:['memory','departure',finale]
  acts.forEach((kind,i)=>insert(length*([.15,.47,.75][i]),kind,Math.min(10,length/(acts.length*2.35))))
 }
 return cues
}
export function storyAt(o){
 const t=finite(o.time),length=Math.max(1,finite(o.duration,120))
 let kind=o.story||'off',start=finite(o.storyStart),end=finite(o.storyEnd,start+8)
 if(kind==='auto'){
  const cues=planStory(length)
  let i=0
  while(i+1<cues.length&&cues[i+1].time<=t)i++
  kind=cues[i].story;start=cues[i].time;end=cues[i+1]?.time??length
 }else if(!Number.isFinite(o.storyStart)){
  start=Math.floor(t/10)*10;end=start+10
 }
 if(!['memory','departure','pullover','reunion'].includes(kind))return null
 const span=Math.max(.2,end-start),age=clamp(t-start,0,span)
 const dissolve=Math.min(.85,span*.21)
 return {kind,age,span,progress:age/span,mix:smooth(age/dissolve)*smooth((span-age)/dissolve)}
}

// Each 16-beat shot uses a distinct camera path; cuts fall on a downbeat.
export function shotAt(o){
 const t=finite(o.time),beat=finite(o.beat,t*1.6)
 const slot=Math.floor(beat/16)
 let k=o.camera||'manual'
 let u=beat/16-slot
 if(k==='auto'){
  const timed=o.shotEnd>o.shotStart
  if(timed)u=clamp((t-o.shotStart)/(o.shotEnd-o.shotStart))
  // Pass shotEnergy/shotVoice and shotEmotion sampled once per shot.
  // An instantaneous syllable must not trigger an unintended edit.
  const key=timed?Math.round(o.shotStart*2):slot
  const quality=o.shotEmotion||(timed?o.emotion:null)
  const voice=finite(o.shotVoice,.45),energy=finite(o.shotEnergy,.45)
  if(voice<.09)k='orbit'
  else if(quality==='despair'||(emotional.has(quality)&&energy<.73))k='close'
  else if(energy>.75)k=key%2?'orbit':'wide'
  else k=['medium','close','orbit','medium','wide','close'][(key%6+6)%6]
 }else u=.5-.5*Math.cos(t*.32)
 const e=smooth(u),move=e*2-1
 const sign=(k==='manual'||o.camera!=='auto')?1:slot%2?1:-1
 const pose={
  close:[.46,.11*move,.04,.018,-.012],
  medium:[1.05,.26*move,.05,.05,-.13],
  wide:[2.15,.18*move,.12,.19,-.37],
  orbit:[1.79,.51*move,.14,.08,-.28]
 }[k]
 if(!pose)return null
 const [size,angle,travel,rise,offset]=pose
 return {kind:k,height:size*(1-travel*move),angle:angle*sign,
  y:rise*Math.cos(Math.PI*u),offset,progress:u}
}
export const palettes={
 day:[0xffefd7,0xb7e8ff,1.15,0x88b6d6],
 dawn:[0xffbc8b,0x9d8aff,.97,0xc48391],
 sunset:[0xff9962,0xa284ff,.86,0xb76859],
 night:[0xaacbff,0x7384ff,.64,0x182349],
 concert:[0xff85be,0x6acdff,.83,0x3a2669],
 warm:[0xffd692,0xff916f,1.02,0xc18470],
 fury:[0xff8a66,0xe02258,.86,0x641929]
}
export function lightingAt(o){
 const mode=o.light
 if(!mode||mode==='off')return null
 let key=mode
 if(mode==='auto')key=({sad:'night',angry:'fury',longing:'sunset',joy:'warm',despair:'night'})[o.emotion]||(o.energy>.72?'concert':'day')
 const [from,rim,level,haze]=palettes[key]||palettes.day
 const t=finite(o.time),beat=finite(o.beat,t*1.8)
 const pulse=(.5+.5*Math.cos(beat*Math.PI*2))**3
 const gain=level*(key==='concert'?1+.18*pulse*clamp(finite(o.energy,.5)):1)
 const sky=mode==='dawn'||mode==='sunset'
 const fraction=Number.isFinite(o.lightStart)&&o.lightEnd>o.lightStart
  ?clamp((t-o.lightStart)/(o.lightEnd-o.lightStart))
  :clamp(t/Math.max(1,finite(o.duration,60)))
 const sun=sky?(key==='dawn'?fraction:1-fraction):.68
 return {key,from,rim,gain,haze,sun,sky,pulse}
}
