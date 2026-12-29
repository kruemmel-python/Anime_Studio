import {concertParts,detectConcert,readConcert,sections} from './concert.mjs'
import {songName} from './village.js'
import {choruses} from './stand.js'
import onyxCatalog from './onyx-catalog.mjs'
import {balladParts,balladPose,planBallad} from './ballad.mjs'
import {parts,score,matches} from './allein-score.js'
import motions from './motions/catalog.js'
import {file,usingWav} from './sound.js'
import {planSong} from './song-plan.js'
import {musicBeat,vocalFrame,scanWav} from './vocals.js'
const $=id=>document.getElementById(id)
const catalog=[...motions,...parts,...balladParts,...onyxCatalog]
const byId=new Map([...catalog,...concertParts].map(c=>[c.id,c]))
const info=id=>byId.get(id)
function fmt(t){
 const cs=Math.round(t*100)
 return Math.floor(cs/6000)+':'+((cs%6000)/100).toFixed(2).padStart(5,'0')
}
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
const total=items=>items.reduce((s,c)=>s+c.length,0)
const smooth=x=>x*x*(3-2*x)
export function sequenceAt(items,t){
 let start=0
 const layer=(c,at,weight)=>{
  // Sample the original curves, including the fractional first frame.
  const clip=info(c.id)
  if(clip.concert)return {id:"onyx40",time:0,weight}
  const show=c.show&&{x:c.show.x+c.show.dx*at/c.length,z:c.show.z+c.show.dz*at/c.length,voice:c.show.voice}
  return {show,id:clip.source||c.id,time:(clip.start||0)+Math.min(clip.duration,c.offset+at*c.speed),weight}
 }
 for(let i=0;i<items.length;i++){
  const c=items[i],local=t-start
  if(t<start+c.length||i===items.length-1&&t<=start+c.length+1e-8){
   const clip=info(c.id)
   if(clip.solo)return {index:i,layers:[],solo:clip.start+c.offset+Math.min(local,c.length)*c.speed}
   const prev=info(items[i-1]?.id)?.solo?null:items[i-1],fade=Math.min(c.fade,c.length/2)
   const next=items[i+1]
   if(c.show){
    // Ease both source clocks across the cut, preserving their velocities
    // at the edges of the overlap, including when seeking backwards.
    const blend=(a,b,h,u)=>{
     const first=layer(a,a.length-h*(1-u)**2,1)
     const second=layer(b,h*u*u,smooth(u))
     return {layers:[first,second],index:i,singing:true}
    }
    const before=prev?.show?Math.min(fade/2,prev.length/3):0
    const after=next?.show?Math.min(next.fade/2,next.length/4,c.length/3):0
    if(local<before)return blend(prev,c,before,.5+local/(2*before))
    if(c.length-local<after)return blend(c,next,after,.5-(c.length-local)/(2*after))
    if(!prev||prev.show)return {layers:[layer(c,local,1)],index:i,singing:true}
   }
   const w=prev&&local<fade?smooth(local/fade):1
   const layers=[]
   if(prev&&w<1)layers.push(layer(prev,prev.length,1))
   layers.push(layer(c,Math.min(local,c.length),w))
   return {layers,index:i,singing:layers.at(-1).id==='clip13'}
  }
  start+=c.length
 }
 // Release after the last sample, never at the expense of the clip itself.
 if(items.length&&t-start<.18){
  const c=items.at(-1)
  if(info(c.id).solo)return {index:-1,layers:[],solo:info(c.id).start+c.offset+c.length*c.speed}
  const last=layer(c,c.length,1-smooth((t-start)/.18))
  return {layers:[last],index:-1,singing:last.id==='clip13'}
 }
 return null
}
export function createSequence(getBank,reset,prepareSolo,prepareConcert){
 document.querySelector('.left').insertAdjacentHTML('beforeend',`
 <section class="panel" id="score">
 <div class="seqRow"><button id="rewind" title="Zum Anfang">|◀</button><button id="seqPlay">▶ Start</button>
 <output id="counter"></output><span id="seqTempo"></span><span class="grow"></span>
 <button id="seqWav">WAV / MP3</button><button id="seqFit">Übersicht</button><button id="zoomOut">−</button><button id="zoomIn">+</button></div>
 <div id="editTools" class="seqRow" role="group" aria-label="Zeitleiste bearbeiten"></div>
 <div id="clipMenu" hidden></div>
 <div id="scrollScore"><div id="ruler"><canvas id="waveform" height="62"></canvas><div id="lane"></div><i id="needle"></i></div></div>
 <div class="seqRow"><span id="songLabel">Freie Vorschau</span><span class="grow"></span><button id="fillSong" title="Folge wiederholen oder kürzen, bis sie genau zur WAV passt">Auf Audiolänge</button><span id="coverage"></span></div>
 </section>`)
 document.querySelector('main').insertAdjacentHTML('beforeend',`
 <section class="panel" id="clipPanel">
 <h2>Animationsstudio<span class="grow"></span><button id="seqClose" title="Schließen">×</button></h2>
 <div class="seqRow"><button id="seqSave">Exportieren</button><button id="seqLoad">Importieren</button><input id="scoreFile" type="file" accept=".json" hidden><button id="undo" title="Rückgängig">↶</button></div>
 <label class="seqRow" id="templateRow">Vorlage<select id="seqTemplate">
 <option value="auto">Automatisch</option><option value="concert">Onyx · Walkürenkonzert</option><option value="ballad">Emotionale Ballade</option></select></label>
 <button id="generateSong" title="Eine bearbeitbare Choreografie für die geladene Audiodatei erstellen">Song choreografieren</button>
 <div id="seqStatus" role="status"></div>
 <button id="seqRetry" hidden>Analyse fortsetzen</button>
 <h3 id="clipCount">Bibliothek</h3><input id="onyxSearch" hidden placeholder="Onyx-Clips suchen …" aria-label="Onyx-Clips suchen"><div id="library"></div>
 <h3 id="selection">Clip auswählen</h3>
 <fieldset id="settingsClip">
 <div class="seqRow"><button id="earlier" title="Nach links">←</button><button id="later" title="Nach rechts">→</button><button id="duplicate">Duplizieren</button><button id="removeClip">Löschen</button></div>
 <div id="concertEdit" hidden>
 <select id="concertPart" aria-label="Konzertabschnitt"><option value="onyx-verse">Strophe · ohne Flügel</option><option value="onyx-chorus">Refrain · Flügelschlag</option><option value="onyx-outro">Abflug am Ende</option></select>
 <label>Beginn (s)<input id="partFrom" type="number" step=".1" min="0"></label>
 <label>Ende (s)<input id="partTo" type="number" step=".1" min="0"></label></div>
 <div id="fields"><label>Start im Clip (s)<input id="offset" type="number" step=".01" min="0"></label>
 <label>Dauer (s)<input id="lengthClip" type="number" step=".01" min=".05"></label>
 <label>Tempo (%)<input id="speed" type="number" step="1" min="25" max="300"></label>
 <label>Übergang (s)<input id="fade" type="number" step=".05" min="0"></label></div>
 <div class="seqRow"><button id="alignBeat">Ende auf Beat</button><button id="cut">Hier teilen</button></div>
 </fieldset></section>`)
 let items=[],history=[],selected=-1,zoom=0,position=0,playing=false,origin=0,previous=null
 let frameTime=null,mono=null,concert=null
 function updateConcert(){
  concert=items.some(c=>info(c.id)?.concert)?readConcert(items):null
 }
 function concertAt(t){
  if(!concert||!isOnyx())return null
  const at=locate(t).i
  const part=items[Math.min(at,items.length-1)]
  return info(part?.id)?.concert?concert:null
 }
 let key='sequence:free',blob=null,peaks=[],loading=false,failed=false,revision=0,beat=null,drag=-1
 const open=()=>document.body.classList.contains('composing')
 const wav=()=>usingWav()&&!!blob
 const current=()=>frameTime??(wav()?file.currentTime:position)
 const start=i=>total(items.slice(0,i))
 const duration=()=>Math.max(1,total(items),wav()&&Number.isFinite(file.duration)?file.duration:0)
 const status=t=>$('seqStatus').textContent=t
 const active=()=>open()&&!!items.length
 function pause(){playing=false;if(wav())file.pause()}
 function seek(t){
  t=clamp(t,0,duration())
  if(wav()){
   if(Number.isFinite(file.duration)){
    file.currentTime=Math.min(t,file.duration)
    $('seek').value=file.currentTime
   }
  }
  else{position=t;origin=performance.now()-1000*t}
 }
 let clipboard=[],anchor=-1,redo=[]
 const range=()=>anchor<0?[selected,selected]:[Math.min(anchor,selected),Math.max(anchor,selected)]
 const snapshot=()=>JSON.stringify({items,selected,anchor,time:current()})
 function undoPoint(){
  history.push(snapshot());if(history.length>60)history.shift()
  redo=[]
 }
 function recall(from,to){
  if(!from.length)return
  pause();to.push(snapshot())
  const state=JSON.parse(from.pop())
  items=state.items;syncTemplate();selected=state.selected;anchor=state.anchor
  seek(state.time);save();draw();prepare()
 }
 // The clipboard belongs to the timeline, leaving system text and file copies alone.
 const commands=[
  ['split','Teilen','S'],['cut','Ausschneiden','Strg+X'],['copy','Kopieren','Strg+C'],
  ['paste','Einfügen','Strg+V'],['delete','Entfernen','Entf'],['back','↶','Strg+Z'],['forward','↷','Strg+Y']
 ]
 const menu=$('clipMenu'),tools=$('editTools')
 for(const [id,label,shortcut] of commands){
  const name=id==='back'?'Rückgängig':id==='forward'?'Wiederholen':label
  for(const parent of [tools,menu]){
   const b=document.createElement('button')
   b.dataset.edit=id;b.title=name+' ('+shortcut+')';b.setAttribute('aria-label',name)
   b.textContent=parent===tools?label:name
   if(parent===menu){
    const hint=document.createElement('small');hint.textContent=shortcut;b.append(hint)
   }
   b.onclick=()=>edit(id)
   parent.append(b)
  }
 }
 function editState(){
  for(const b of document.querySelectorAll('#score [data-edit]')){
   const id=b.dataset.edit
   b.disabled=id==='paste'?!clipboard.length:id==='back'?!history.length:id==='forward'?!redo.length:
    id==='split'?!items.length||items.length>=2000:selected<0
   if(id==='paste')b.title=clipboard.length?'Am Abspielkopf einfügen · '+clipboard.length+' Clip(s) (Strg+V)':'Zwischenablage leer'
  }
 }
 function locate(t){
  let at=0
  for(let i=0;i<items.length;i++){
   const end=at+items[i].length
   if(t<end-.000001)return {i,offset:Math.max(0,t-at)}
   at=end
  }
  return {i:items.length,offset:0}
 }
 function divide(i,offset){
  const c=items[i]
  const second={...c,offset:c.offset+offset*c.speed,length:c.length-offset,fade:0}
  if(c.show){
   const {x,z,dx,dz}=c.show,r=offset/c.length
   second.show={...c.show,x:x+r*dx,z:z+r*dz,dx:dx*(1-r),dz:dz*(1-r)}
   c.show={...c.show,dx:dx*r,dz:dz*r}
  }
  items.splice(i+1,0,second)
  c.length=offset
 }
 function edit(id){
  menu.hidden=true
  if(id==='back')return recall(history,redo)
  if(id==='forward')return recall(redo,history)
  if(id==='paste'||id==='split'){
   if(id==='paste'&&!clipboard.length)return
   pause()
   const {i,offset}=locate(current()),c=items[i]
   const inside=c&&offset>=.05&&c.length-offset>=.05
   if(id==='split'&&!inside)return status('Für einen Schnitt mindestens 0,05 s Abstand zum Cliprand lassen.')
   const count=id==='paste'?clipboard.length:0
   if(items.length+count+Number(!!inside)>2000)return status('Maximal 2000 Clips')
   undoPoint()
   if(inside)divide(i,offset)
   const insert=(inside||(c&&offset>c.length/2))?i+1:i
   if(count)items.splice(insert,0,...clipboard.map(c=>({...c})))
   commit(insert,true)
   if(count){
    anchor=insert;selected=insert+count-1
    seek(start(insert+count));draw()
   }
   return
  }
  if(selected<0)return
  const [a,b]=range()
  if(id==='cut'||id==='copy'){
   clipboard=items.slice(a,b+1).map(c=>({...c}))
   editState()
   if(id==='copy')return status(clipboard.length===1?'Clip kopiert · Strg+V zum Einfügen':clipboard.length+' Clips kopiert')
  }
  if(id==='cut'||id==='delete'){
   pause();undoPoint();items.splice(a,b-a+1)
   seek(start(a));commit(Math.min(a,items.length-1))
  }
 }
 function choose(i,extend=false){
  if(extend&&i>=0&&selected>=0){if(anchor<0)anchor=selected}
  else anchor=-1
  selected=i
 }
 function pointAt(e){
  const rect=$('lane').getBoundingClientRect()
  return clamp((e.clientX-rect.left)/rect.width,0,1)*duration()
 }
 function selectAt(t,extend=false){
  pause();seek(t)
  const {i}=locate(t)
  choose(i<items.length?i:-1,extend&&i<items.length)
  draw()
 }
 $('lane').onclick=e=>{if(e.target===$('lane'))selectAt(pointAt(e))}
 $('scrollScore').oncontextmenu=e=>{
  e.preventDefault();pause()
  const t=pointAt(e),i=locate(t).i,[a,b]=range()
  if(i>=a&&i<=b)seek(t)
  else selectAt(t)
  menu.hidden=false
  menu.style.left=clamp(e.clientX,6,innerWidth-menu.offsetWidth-6)+'px'
  const above=$('lane').getBoundingClientRect().top-menu.offsetHeight-6
  menu.style.top=clamp(above,6,innerHeight-menu.offsetHeight-6)+'px'
 }
 document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))menu.hidden=true},true)
 window.addEventListener('blur',()=>menu.hidden=true)
 $('scrollScore').addEventListener('scroll',()=>menu.hidden=true)
 window.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&['KeyS','KeyO'].includes(e.code))return
  if(document.body.classList.contains('filmEdit'))return
  if(!open()||e.altKey||e.isComposing||e.target.closest?.('input,textarea,select,[contenteditable],dialog,#blendPanel')||document.querySelector('dialog[open]'))return
  if(!menu.hidden&&e.key==='Escape'){menu.hidden=true;e.stopImmediatePropagation();return}
  const action=e.ctrlKey||e.metaKey?
   {KeyX:'cut',KeyC:'copy',KeyV:'paste',KeyZ:e.shiftKey?'forward':'back',KeyY:'forward'}[e.code]:
   {KeyS:'split',Delete:'delete'}[e.code]
  if(!action)return
  e.preventDefault();e.stopImmediatePropagation()
  if(!e.repeat)edit(action)
 },true)

 function save(){
  try{localStorage.setItem(key,JSON.stringify(items))}catch{status('Speicher voll · bitte exportieren')}
 }
 async function prepare(){
  updateConcert()
  const bank=getBank(),r=++revision
  failed=false;loading=true;status('Bewegungen werden vorbereitet …')
  try{
   if(concert)await prepareConcert()
   for(const id of new Set(items.map(c=>c.id))){
    if(info(id).concert)continue
    if(r!==revision)return
    if(info(id).solo){await prepareSolo();continue}
    await bank?.load(info(id).source||id)
   }
   if(r===revision)status(concert?(concert.ranges.length?concert.ranges.length+' × Refrain · Abschnitt zum Anpassen wählen':'Kein eindeutiger Refrain · Clip teilen und Abschnitt zuweisen'):items.length?'Lokal gespeichert · Clips zum Sortieren ziehen':'Mit + den ersten Clip hinzufügen')
  }catch(e){if(r===revision){failed=true;status('Clip konnte nicht geladen werden');console.error(e)}}
  finally{if(r===revision)loading=false}
 }
 function changed(){
  $('compose').hidden=false
  switchSong()
  library()
  if(open()){reset();prepare();draw()}
 }
 function close(){if(!open())return;menu.hidden=true;pause();reset();document.body.classList.remove('composing');$('compose').textContent='Animationsstudio'}
 $('compose').onclick=()=>{
  if(open())return close()
  document.body.classList.add('composing');$('compose').textContent='Zurück';changed();wave()
 }
 $('seqClose').onclick=close
 $('seqWav').onclick=()=>$('choose').click()
 $('seqRetry').onclick=()=>{
  $('seqRetry').hidden=true
  if(wav()&&$('vocalStatus').dataset.failed)scanWav()
 }
 $('rewind').onclick=()=>seek(0)
 $('seqPlay').onclick=()=>{
  if(wav()){$('play').click();return}
  if(playing){pause();return}
  if(position>=total(items))position=0
  playing=true;origin=performance.now()-position*1000
 }
 function commit(i,jump=false){
  anchor=-1;menu.hidden=true
  selected=clamp(i,0,items.length-1)
  if(!items.length){selected=-1;position=0;playing=false}
  if(jump&&selected>=0){pause();seek(start(selected))}
  save();draw();prepare()
 }
 const isOnyx=()=>!!getBank()?.onyx
 function library(){
  const special=isOnyx()
  $('onyxSearch').hidden=!special
  for(const opt of $('seqTemplate').options){
   opt.hidden=opt.value==='ballad'&&special
   if(opt.value==='concert')opt.textContent=special?'Onyx · Walkürenkonzert':'Walkürenkonzert · zu Onyx wechseln'
  }
  if($('seqTemplate').selectedOptions[0]?.hidden)$('seqTemplate').value='auto'
  let count=0
  for(const b of $('library').children){
   const c=info(b.dataset.clip)
   b.hidden=!!c.onyx!==special||special&&!c.name.toLowerCase().includes($('onyxSearch').value.toLowerCase().trim())
   b.disabled=!getBank()&&!c.solo
   if(!b.hidden)count++
  }
  $('clipCount').textContent=(special?'Seraph Onyx':'Bibliothek')+' · '+count+' Clips'
 }
 $('onyxSearch').oninput=library
 for(const c of catalog){
  const b=document.createElement('button')
  b.hidden=!!c.onyx;b.title=c.name;b.dataset.clip=c.id;b.innerHTML='<span>'+c.name+'</span><small>'+c.duration.toFixed(2)+' s</small><b>＋</b>'
  b.onclick=()=>{if(items.length>=2000)return status('Maximal 2000 Clips');undoPoint();items.push({id:c.id,length:c.duration,offset:0,speed:1,fade:.18});commit(items.length-1,true);$('scrollScore').scrollLeft=$('ruler').scrollWidth}
  $('library').append(b)
 }
 function move(i,j){
  if(i<0||j<0||j>=items.length||i===j)return
  undoPoint();items.splice(j,0,items.splice(i,1)[0]);commit(j,true)
 }
 $('earlier').onclick=()=>move(selected,selected-1)
 $('later').onclick=()=>move(selected,selected+1)
 $('duplicate').onclick=()=>{undoPoint();items.splice(selected+1,0,{...items[selected]});commit(selected+1,true)}
 $('removeClip').onclick=()=>edit('delete')
 $('undo').onclick=()=>edit('back')
 $('cut').onclick=()=>edit('split')
 let generating=false
 $('seqTemplate').onchange=async()=>{
  const menu=$('seqTemplate')
  if(menu.value!=='concert'||isOnyx())return
  pause()
  generating=true;menu.disabled=true
  try{
   await prepareConcert(true)
   menu.value='concert'
   status(wav()?'Bereit · Refrains erkennen & anwenden':'WAV oder MP3 für Onyx laden')
  }catch(e){
   menu.value='auto';status(e.message)
  }finally{generating=false;menu.disabled=false}
 }
 $('generateSong').onclick=async()=>{
  if(generating)return
  if(!wav()){ $('choose').click();return }
  if(!peaks.length||$('play').disabled)return status('Bitte die Audioanalyse abwarten.')
  const src=blob,rev=revision
  pause();generating=true
  status('Passende Bewegungen und Übergänge suchen …')
  try{
   const plan=isOnyx()?onyxPlan():$('seqTemplate').value==='ballad'?planBallad(file.duration,peaks,musicBeat,vocalFrame)
    :matches(blob)?score():await planSong(file.duration,peaks,musicBeat,vocalFrame)
   if(src!==blob||!open()||rev!==revision||!wav())return
   const list=valid(plan)
   undoPoint();items=list;zoom=0;commit(0,true);$('scrollScore').scrollLeft=0
  }catch(e){status(e.message)}
  finally{generating=false}
 }
 const loopLast=()=>items.at(-1)?.id==='clip16'
 $('fillSong').onclick=()=>{
  if(!wav()||!items.length||!Number.isFinite(file.duration))return
  const repeat=loopLast()
  const list=repeat?items.slice(0,-1):[]
  let left=file.duration-total(list)
  if(left<=.000001)return status('Die vorherigen Clips füllen die WAV bereits aus.')
  while(left>.000001){
   if(list.length===2000)return status('Zu viele Wiederholungen · längere Clips wählen')
   const c=repeat?items.at(-1):items[list.length%items.length],length=Math.min(c.length,left)
   list.push({...c,length});left-=length
  }
  undoPoint();items=list;commit(0,true)
 }
 function retime(c,speed){const span=c.speed*c.length;c.speed=clamp(speed,.25,3);c.length=span/c.speed}
 $('alignBeat').onclick=()=>{
  const c=items[selected],end=start(selected+1),n=musicBeat(end)
  if(n==null)return status('WAV mit erkennbaren Beats laden')
  let t=end
  for(let k=0;k<4;k++)t+=(Math.round(n)-musicBeat(t))/(musicBeat(t+1)-musicBeat(t))
  const speed=c.speed*c.length/(t-start(selected))
  if(!(speed>=.25&&speed<=3))return status('Kein passender Beat im Tempobereich')
  undoPoint();retime(c,speed);commit(selected)
 }
 for(const id of ['offset','lengthClip','speed','fade'])$(id).onchange=()=>{
  const c=items[selected],v=$(id).valueAsNumber,d=info(c.id).duration
  if(!Number.isFinite(v))return draw()
  undoPoint()
  if(id==='speed')retime(c,v/100)
  if(id==='offset')c.offset=clamp(v,0,d-.15)
  if(id==='fade')c.fade=clamp(v,0,5)
  c.length=clamp(id==='lengthClip'?v:c.length,.05,(d-c.offset)/c.speed)
  commit(selected)
 }
 $('concertPart').onchange=()=>{
  const id=$('concertPart').value
  if(id==='onyx-outro'&&selected!==items.length-1){draw();return}
  undoPoint();Object.assign(items[selected],{id,speed:1,offset:0,fade:0});commit(selected)
 }
 for(const [id,delta] of [['partFrom',0],['partTo',1]])$(id).onchange=()=>{
  const i=selected+delta
  if(!items[i-1]||!items[i]||!Number.isFinite($(id).valueAsNumber))return draw()
  const t=clamp($(id).valueAsNumber,start(i-1)+.05,start(i+1)-.05)
  const diff=t-start(i)
  undoPoint();items[i-1].length+=diff;items[i].length-=diff;commit(selected)
 }
 function draw(){
  const c=items[selected]
  const part=!!info(c?.id)?.concert
  $('concertEdit').hidden=!part
  $('fields').style.display=part?'none':''
  $('alignBeat').hidden=part
  if(part){
   $('concertPart').value=c.id
   $('concertPart').lastElementChild.disabled=selected!==items.length-1
   $('partFrom').disabled=!info(items[selected-1]?.id)?.concert
   $('partTo').disabled=!info(items[selected+1]?.id)?.concert
   $('partFrom').value=+start(selected).toFixed(3)
   $('partTo').value=+start(selected+1).toFixed(3)
  }
  $('duplicate').disabled=items.length>=2000;$('cut').disabled=items.length>=2000
  $('settingsClip').disabled=!c;$('undo').disabled=!history.length
  $('selection').textContent=c?(selected+1)+' · '+info(c.id).name:'Clip auswählen'
  $('earlier').disabled=selected===0;$('later').disabled=selected===items.length-1
  for(const [id,v] of Object.entries({offset:c?.offset,lengthClip:c?.length,speed:c?.speed*100,fade:c?.fade}))$(id).value=c?+v.toFixed(3):''
  $('lane').replaceChildren();delete $('lane').dataset.current
  editState()
  const [first,last]=range()
  if(first!==last)$('selection').textContent=(last-first+1)+' Clips ausgewählt'
  const span=duration()
  let cursor=0
  items.forEach((clip,i)=>{
   const b=document.createElement('button')
   if(info(clip.id).concert)b.dataset.part=clip.id
   b.textContent=(i+1)+' · '+info(clip.id).name;b.title=b.textContent+' · '+fmt(cursor)+' – '+fmt(cursor+clip.length)
   b.style.left=cursor/span*100+'%'
   cursor+=clip.length
   b.style.right=Math.max(0,1-cursor/span)*100+'%'
   b.classList.toggle('picked',i>=first&&i<=last)
   b.draggable=true;b.ondragstart=()=>drag=i;b.ondragend=()=>drag=-1
   b.ondragover=e=>e.preventDefault();b.ondrop=e=>{e.preventDefault();move(drag,i)}
   b.onclick=e=>{choose(i,e.shiftKey);pause();seek(e.detail?pointAt(e):start(i));draw()}
   $('lane').append(b)
  })
  $('fillSong').textContent=loopLast()?'Loop bis WAV-Ende':'Auf Audiolänge'
  $('fillSong').title=loopLast()?'Nur den letzten Singing Loop wiederholen und am WAV-Ende kürzen':'Gesamte Folge auf WAV-Länge bringen'
  $('fillSong').hidden=!wav()||!items.length||!Number.isFinite(file.duration)
  $('coverage').textContent='Animation '+fmt(total(items))+(wav()&&Number.isFinite(file.duration)?' / Audio '+fmt(file.duration):'')
  $('songLabel').textContent=wav()?blob.name||'WAV':'Freie Vorschau'
  paint()
 }
 function paint(){
  if(!open())return
  const w=Math.min(16000,Math.max($('scrollScore').clientWidth,Math.round(duration()*zoom)))
  $('ruler').style.width=w+'px'
  const canvas=$('waveform');canvas.width=w
  const ctx=canvas.getContext('2d'),px=w/duration()
  ctx.font='11px sans-serif';ctx.fillStyle='#b8b2c9'
  const step=[.25,.5,1,2,5,10,15,30,60,120,300,600].find(s=>s*px>58)||1200
  for(let t=0;t<duration();t+=step)ctx.fillText(fmt(t),t*px+3,12)
  const span=wav()&&Number.isFinite(file.duration)?file.duration*px:0
  ctx.fillStyle='#71d9c1'
  for(let x=0;x<span&&peaks.length;x++){
   const h=Math.max(1,peaks[Math.floor(x/span*peaks.length)]*21)
   ctx.fillRect(x,39-h,1,2*h)
  }
  if(beat!=null&&px>6){
   let last=-Infinity
   for(let x=0;x<span;x++){
    const n=Math.floor(musicBeat(x/px))
    if(n!==last){ctx.fillStyle=n%4?'#ffffff30':'#ffffff88';ctx.fillRect(x,17,1,45);last=n}
   }
  }
  if(!items.length){ctx.fillStyle='#afa8c3';ctx.fillText('Clips rechts in der Bibliothek auswählen',8,40)}
 }
 $('waveform').onpointerdown=e=>{if(e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);selectAt(pointAt(e),e.shiftKey)}
 $('waveform').onpointermove=e=>{if(e.buttons===1)seek(e.offsetX/e.currentTarget.width*duration())}
 $('waveform').onpointerup=e=>{if(e.button===0&&!e.shiftKey)selectAt(pointAt(e))}
 $('seqFit').onclick=()=>{zoom=0;paint()}
 for(const [id,f] of [['zoomIn',2],['zoomOut',.5]])$(id).onclick=()=>{zoom=$('waveform').width/duration()*f;paint();$('scrollScore').scrollLeft=current()/duration()*$('waveform').width-120}
 new ResizeObserver(paint).observe($('scrollScore'))
 let decoded=null
 async function wave(){
  if(!wav()||!open()||decoded===blob)return
  const src=decoded=blob
  try{
   const audio=await new OfflineAudioContext(1,1,8000).decodeAudioData(await src.arrayBuffer())
   if(src!==blob)return
   const samples=audio.getChannelData(0),bins=new Float32Array(Math.min(samples.length,16000))
   for(let i=0;i<samples.length;i++){
    const j=Math.floor(i*bins.length/samples.length)
    bins[j]=Math.max(bins[j],Math.abs(samples[i]))
   }
   mono=samples;peaks=bins;paint()
  }catch{status('Wellenform nicht verfügbar')}
 }
 function valid(list,special=isOnyx()){ 
  if(!Array.isArray(list)||list.length>4000)throw Error()
  return list.flatMap(({id,speed,length,offset,fade,show})=>{
   const c=info(id)
   if(!c||!!c.onyx!==special||![speed,length,offset,fade].every(Number.isFinite)||speed<.25||speed>3||length<=0||offset<0||fade<0||fade>5)throw Error()
   // Old projects used a loop twice as long. Keep all following cue times.
   const end=offset+length*speed
   if(id==='clip16'&&end>c.duration+1e-8&&end<=2*c.duration+.001){
    if(offset>=c.duration)return {id,speed,length,offset:offset-c.duration,fade}
    const first=(c.duration-offset)/speed
    return [{id,speed,length:first,offset,fade},{id,speed,length:length-first,offset:0,fade}]
   }
   if(end>c.duration+.001)throw Error()
   if(show){
    const {x,z,dx,dz,voice}=show
    if(![x,z,dx,dz,voice].every(Number.isFinite)||[x,z,dx,dz].some(v=>Math.abs(v)>4)||voice<0||voice>1)throw Error()
    return {id,speed,length,offset,fade,show:{x,z,dx,dz,voice}}
   }
   return {id,speed,length,offset,fade}
  })
 }
 function syncTemplate(){
  updateConcert()
  $('seqTemplate').value=concert?'concert':items.some(c=>info(c.id)?.ballad)?'ballad':
   isOnyx()&&!items.length&&$('seqTemplate').value==='concert'?'concert':'auto'
 }
 function switchSong(){
  const next=(isOnyx()?'onyx:':'')+(wav()?'sequence:'+JSON.stringify([blob.name,blob.size,blob.lastModified]):'sequence:free')
  if(next===key)return
  const draft=isOnyx()?(key==='onyx:sequence:free'?items:[]):wav()&&matches(blob)?score():key==='sequence:free'?items:[]
  key=next;history=[];redo=[];anchor=-1;playing=false;position=0
  try{items=valid(JSON.parse(localStorage.getItem(key)??JSON.stringify(draft)))}catch{items=[]}
  selected=items.length?0:-1
  syncTemplate()
  if(open()){draw();prepare();wave()}
  if(items.length)save()
 }
 try{items=valid(JSON.parse(localStorage.getItem(key)||'[]'));selected=items.length?0:-1}catch{}
 file.addEventListener('song',e=>{blob=e.detail;peaks=[];mono=null;decoded=null;switchSong()
  if(!isOnyx()&&matches(blob)&&!open()&&getBank())$('compose').click()
  wave()})
 file.addEventListener('loadedmetadata',()=>{if(open())draw()})
 $('seqSave').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,wav:wav()?blob.name:null,clips:items},null,2)],{type:'application/json'}))
  a.download='KRYTH-Choreografie.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }
 $('seqLoad').onclick=()=>$('scoreFile').click()
 $('scoreFile').onchange=async e=>{
  try{
   const project=JSON.parse(await e.target.files[0].text())
   if(project.version!==1)throw Error()
   const list=valid(project.clips);undoPoint();items=list;syncTemplate();commit(0,true)
  }catch{status('Ungültige Choreografie')}
  e.target.value=''
 }
 function tick(now){
  switchSong()
  if(!open())return null
  if(playing){position=Math.max(0,(now-origin)/1000);if(position>=total(items)){position=total(items);playing=false}}
  const t=current(),running=wav()?!file.paused:playing
  const bpm=wav()?musicBeat(0):null
  if(bpm!==beat){beat=bpm;paint()}
  $('seqTempo').textContent=beat==null?'':$('tempo').textContent
  const ballad=$('seqTemplate').value==='ballad'
  const label=isOnyx()?($('seqTemplate').value==='concert'?(wav()?'Refrains erkennen & anwenden':'WAV / MP3 laden'):'Onyx · Song choreografieren'):ballad?(wav()?'Ballade auf Song anwenden':'WAV / MP3 laden'):wav()&&matches(blob)?'Am Ende Allein · Originalablauf':'Song choreografieren'
  if($('generateSong').textContent!==label)$('generateSong').textContent=label
  $('generateSong').disabled=generating||loading||(!getBank()&&!ballad)||!!(wav()&&(!peaks.length||$('play').disabled))
  const waiting=wav()&&$('play').disabled
  $('seqRetry').hidden=!(waiting&&$('vocalStatus').dataset.failed)
  if(waiting&&$('seqStatus').textContent!==$('vocalStatus').textContent)$('seqStatus').textContent=$('vocalStatus').textContent
  else if(!waiting&&$('seqPlay').dataset.waiting==='true'&&!failed&&!loading)status('Bereit · Clips zum Sortieren ziehen')
  $('seqPlay').dataset.waiting=String(waiting)
  $('seqPlay').textContent=running?'Ⅱ Pause':'▶ Start'
  $('seqPlay').disabled=!running&&(loading||failed||(wav()?$('play').disabled:!items.length))
  $('counter').textContent=fmt(t)
  const x=t/duration()*$('waveform').width,scroll=$('scrollScore')
  $('needle').style.left=x+'px'
  if(running&&(x>scroll.scrollLeft+scroll.clientWidth-4||x<scroll.scrollLeft))scroll.scrollLeft=Math.max(0,x-30)
  const seq=sequenceAt(items,t)
  const lane=$('lane')
  if(lane.dataset.current!==String(seq?.index)){
   lane.dataset.current=String(seq?.index)
   lane.querySelector('.playing')?.classList.remove('playing')
   if(seq&&seq.index>=0)lane.children[seq.index]?.classList.add('playing')
  }
  if(loading||failed||!seq)return null
  let amount=0,voice=0
  for(const layer of seq.layers){
   amount+=((layer.show?1:0)-amount)*layer.weight
   voice+=((layer.show?.voice??0)-voice)*layer.weight
  }
  if(amount){
   // Fixed sample times keep the gesture smooth and reproducible after seeks.
   // Look ahead for the next syllable and keep the mic up across short breaths.
   let count=0,energy=0
   if(wav()){
    const center=Math.floor(t*20)
    for(let j=center-11;j<=center+17;j++){
     const dt=j/20-t
     const window=Math.max(0,1-((dt-.15)/.7)**2)**2
     const frame=vocalFrame(Math.max(0,j/20))
     if(frame){count+=window;energy+=window*clamp(frame.rms/.022,0,1)}
    }
   }
   seq.performance=amount
   seq.lift=count?smooth(clamp(energy/(count*.18),0,1)):voice
  }
  if(seq.solo!=null){
   if(wav())seq.voice=vocalFrame(t)
   const style=info(items[seq.index<0?items.length-1:seq.index].id).ballad
   if(style){
    seq.ballad=balladPose(style,seq.solo,t,wav()?musicBeat(t):null)
    seq.title=wav()?blob.name.replace(/\.(mp3|wav)$/i,''):'Emotionale Ballade'
    seq.solo=t
   }
  }
  previous=getBank()
  return seq
 }
 async function apply(clips,t=0,editor=true){
  const next=valid(clips)
  pause();switchSong()
  if(editor&&!open())$('compose').click()
  if(!editor&&open())close()
  undoPoint();items=next;syncTemplate();selected=items.length?0:-1;anchor=-1
  save();draw()
  if(editor)await prepare()
  if(wav()&&!Number.isFinite(file.duration))await new Promise((resolve,reject)=>{
   function done(){clearTimeout(timer);file.removeEventListener('loadedmetadata',done);file.removeEventListener('error',done);Number.isFinite(file.duration)?resolve():reject(Error('Audio nicht verfügbar'))}
   const timer=setTimeout(done,15000)
   file.addEventListener('loadedmetadata',done);file.addEventListener('error',done)
  })
  seek(t)
 }
 function onyxPlan(){
  if($('seqTemplate').value==='concert'){
   if(!mono?.length)throw Error('Bitte die Wellenform abwarten.')
   if(songName(blob.name)&&Math.abs(file.duration-194.24)<.1)return sections(file.duration,choruses,187)
   return detectConcert(mono,file.duration,musicBeat,vocalFrame)
  }
  const clips=[]
  let t=0,accent=0,quiet=0
  const beat=musicBeat(1)-musicBeat(0)
  const peak=Math.max(...peaks,.001)
  while(t<file.duration&&clips.length<2000){
   let energy=0,voice=0,count=0
   for(let p=t;p<Math.min(t+3,file.duration);p+=.08){
    energy+=peaks[Math.floor(p/file.duration*peaks.length)]||0
    voice+=vocalFrame(p)?.energy||0;count++
   }
   const strong=energy/count/peak>.39
   const index=voice/count>.034?40:strong?[4,11,13,10][accent++%4]:[40,14,22][quiet++%3]
   const {id,duration}=onyxCatalog[index]
   const speed=beat>.6?clamp(duration*beat/Math.max(1,Math.round(duration*beat)),.85,1.15):1
   const length=Math.min(duration/speed,file.duration-t)
   clips.push({id,length,offset:0,speed,fade:.32})
   t+=length
  }
  return clips
 }
 async function choreograph(ballad){
  if(!wav()||!peaks.length||$('play').disabled)throw Error('Bitte die Audioanalyse abwarten.')
  const src=blob
  if(!getBank()&&!ballad)return
  const list=isOnyx()?onyxPlan():ballad?planBallad(file.duration,peaks,musicBeat,vocalFrame):await planSong(file.duration,peaks,musicBeat,vocalFrame)
  if(src!==blob)throw Error('Song gewechselt')
  await apply(list,0,true)
 }
 return {changed,open,active,close,tick,current,seek,pause,duration,choreograph,concertAt,
  frame(t){frameTime=t},ready:()=>!loading&&!failed&&(!wav()||!$('play').disabled),
  snapshot:()=>({clips:structuredClone(items),audio:wav()?blob:null,time:current(),open:open()}),
  validate:valid,apply,restore(){previous?.restore();previous=null}}
}
