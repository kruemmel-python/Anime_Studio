export const feelings={neutral:'Neutral',sad:'Trauer',longing:'Sehnsucht',joy:'Freude',angry:'Wut',despair:'Verzweiflung'}
export const temperaments={
 shy:['Schüchtern',.48,.13,.23,.7],confident:['Selbstbewusst',1.09,-.08,.04,.97],
 fragile:['Verletzlich',.67,.09,.13,.82],rebel:['Rebellisch',1.15,-.06,.17,1.3],
 dream:['Verträumt',.88,.025,.21,.6],fierce:['Aggressiv',1.2,.03,.08,1.65]
}
export const gestures={auto:'Automatisch',rest:'Ruhe',soft:'Zurückhaltend',heart:'Hand am Herzen',open:'Öffnen',wide:'Weite Geste',high:'Anheben'}
export const roles={auto:'Automatisch',first:'Erste Stimme',second:'Zweite Stimme',both:'Gemeinsam'}
export const styles={clean:'Klar',film:'Kino',dream:'Traum',noir:'Noir'}
export const stories={off:'Keine',auto:'Automatisch',memory:'Erinnerung',departure:'Abschied',pullover:'Pullover',reunion:'Wiedersehen'}
export const cameras={manual:'Studio',auto:'Regie',close:'Nah',medium:'Halbnah',wide:'Totale',orbit:'Kamerafahrt'}
export const weather={off:'Keine',rain:'Regen',snow:'Schnee',fog:'Nebel',fire:'Feuer',dust:'Partikel',wind:'Wind'}
export const lights={off:'Studio',auto:'Automatisch',day:'Tag',dawn:'Morgengrauen',sunset:'Sonnenuntergang',night:'Nacht',concert:'Konzert'}
export const bodies={normal:'Natürlich',still:'Still',sway:'Wiegen',accent:'Akzent',lean:'Vorbeugen'}
export function tracks(rooms){
 return {
  music:['Musik',{level:'Lautstärke'}],voice:['Gesang',roles],body:['Körper',bodies],face:['Mimik',feelings],
  eyes:['Blick',{front:'Publikum',left:'Links',right:'Rechts',down:'Boden',up:'Oben'}],
  hands:['Hände',gestures],camera:['Kamera',cameras],light:['Licht',lights],
  room:['Bühne',{base:'Ausgangsbühne',...Object.fromEntries(Object.entries(rooms).map(([id,v])=>[id,v[0]]))}],
  weather:['Effekte',weather],story:['Handlung',stories]
 }
}
export const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
export function validateTracks(input,defs){
 const out={}
 for(const [name,[,choices]] of Object.entries(defs)){
  const rows=input?.[name]??[]
  if(!Array.isArray(rows)||rows.length>6000)throw Error('Ungültige Spur '+name)
  out[name]=rows.map(({time,value,power,fade})=>{
   if(!Object.hasOwn(choices,value)||typeof value!=='string'||![time,power,fade].every(Number.isFinite)||time<0||time>86400||power<0||power>1||fade<0||fade>60)throw Error('Ungültiger Keyframe in '+name)
   return {time,value,power,fade}
  }).sort((a,b)=>a.time-b.time)
 }
 return out
}
export function eventAt(events,t){
 let lo=0,hi=events.length
 while(lo<hi){const mid=(lo+hi)>>1;if(events[mid].time<=t)lo=mid+1;else hi=mid}
 if(!lo)return null
 const v=events[lo-1],prev=events[lo-2],mix=v.fade?ease((t-v.time)/Math.min(v.fade,(events[lo]?.time??Infinity)-v.time)):1
 const power=(prev?.power??(v.value==='level'?1:0))*(1-mix)+v.power*mix
 return {...v,powerTarget:v.power,prev,end:events[lo]?.time,mix,power}
}
export function contribution(e,value){
 if(!e)return 0
 return (e.value===value?e.mix*e.powerTarget:0)+(e.prev?.value===value?(1-e.mix)*e.prev.power:0)
}
export function scoreAt(data,t){
 const out={}
 for(const [name,events] of Object.entries(data.tracks)){
  if(data.mute[name])continue
  const e=eventAt(events,t)
  if(e)out[name]=e
 }
 return out
}
const lexicon={
 joy:/^(freu|glück|lach|tanz|sonn|jubel|hoffnung(?!slos)|strahl|liebe|happy|joy|smil|love)/,
 sad:/^(traur|wein|träne|verlor|einsam|allein|kalt|schmerz|leer|stille|sad|lonely|cry|alone|lost)/,
 angry:/^(wut|zorn|hass|schrei|brenn|kämpf|lüg|verrat|angry|rage|fight|hate)/,
 longing:/^(sehn|vermiss|fehl|zurück|träum|erinner|wünsch|fern|nah|miss|dream|remember|wish)/,
 despair:/^(verzweif|zerbrech|zerbroch|nie$|sterb|ende|hoffnungslos|ertrink|gebroch|kaputt|broken|despair|dying)/
}
export function feeling(text,scores=[],level=0){
 const [happy=0,sad=0,tender=0,excited=0,angry=0,scary=0]=scores
 const weights={joy:happy+.4*excited,sad,longing:tender,angry,despair:scary+.25*sad*level}
 const words=text.toLowerCase().match(/\p{L}+/gu)||[]
 for(const [i,w] of words.entries()){
  const negative=words.slice(Math.max(0,i-2),i).some(s=>/^(nicht|kein\w*|not|never)$/.test(s))
  for(const [id,re] of Object.entries(lexicon))if(re.test(w)){
   const key=negative?(id==='joy'?'sad':'longing'):id
   weights[key]+=.42
  }
 }
 const [key,confidence]=Object.entries(weights).sort((a,b)=>b[1]-a[1])[0]
 return confidence<.012?(level>.75?'joy':level<.14?'sad':'neutral'):key
}
// Mark recurring sung phrases. A repeated three-word fragment is useful
// even when recognition moved a line over a section boundary.
export function markChoruses(phrases){
 const seen=new Map()
 for(const p of phrases){
  p.chorus=false
  const w=(p.text||'').toLowerCase().match(/\p{L}+/gu)||[]
  for(let i=2;i<w.length;i++){
   const fragment=w.slice(i-2,i+1).join(' ')
   const earlier=seen.get(fragment)
   if(!earlier)seen.set(fragment,p)
   else if(p.time-earlier.time>=14&&Math.max(earlier.level,p.level)>.48){
    earlier.chorus=p.chorus=true
   }
  }
 }
 if(!phrases.some(p=>p.chorus)&&phrases.length>=6){
  const peaks=phrases.filter(p=>p.voice>.16&&p.level>.77)
  if(peaks.length>=2&&peaks.length<phrases.length*.5){
   for(const p of peaks)p.chorus=true
  }
 }
 return phrases
}
export function makeTracks(phrases,duration,defs,planStory,withStory){
 const tr=validateTracks({},defs)
 function add(name,time,value,power=1,fade=.65){
  if(time<0||time>=duration)return
  tr[name].push({time,value,fade:Math.min(fade,time||0),power:clamp(power)})
 }
 add('music',0,'level');add('voice',0,'auto')
 let n=0
 for(const {time,emotion,level,voice,chorus} of phrases){
  const high=chorus||level>.68,soft=['longing','sad','despair'].includes(emotion)
  add('face',time,emotion,.45+level*.5+(chorus?.12:0))
  add('body',time,high?'accent':soft?'sway':'normal',.44+.5*level)
  add('eyes',time,voice<.08?(n%2?'left':'right'):soft&&n%3===0?'down':'front',.67)
  add('hands',time,high?['wide','open','high'][n%3]:soft&&n%3===1?'heart':n%2?'soft':'rest',.8,1.4)
  add('camera',time,voice<.08?'orbit':high?'wide':soft?'close':n%3?'medium':'orbit',1,1.15)
  add('light',time,high?'concert':soft?'night':n%2?'sunset':'dawn',.54+.43*level,1.8)
  n++
 }
 if(withStory)for(const e of planStory(duration,phrases))if(Object.hasOwn(stories,e.story))add('story',e.time,e.story,1,.8)
 return tr
}
