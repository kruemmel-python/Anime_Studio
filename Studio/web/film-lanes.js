import {by as $,options} from './film-ui.js'
import {clamp} from './film-score.mjs'
const button=(label,cls)=>{const b=document.createElement('button');b.textContent=label;b.className=cls;return b}
export function editLanes(timeline,defs,getData,notify){
 const root=$('filmLanes'),track=$('keyTrack'),value=$('keyValue'),power=$('keyPower'),fade=$('keyFade'),time=$('keyTime')
 let selected=null,clipboard=null
 const back=[],forward=[]
 options(track,Object.fromEntries(Object.entries(defs).map(([id,[label]])=>[id,label])))
 function capture(){
  const {tracks,mute}=getData()
  return structuredClone({tracks,mute})
 }
 function remember(){
  back.push(capture());if(back.length>60)back.shift();forward.length=0
 }
 function recall(source,target){
  if(!source.length)return
  target.push(capture())
  Object.assign(getData(),source.pop());pick(track.value,null);change()
 }
 function change(){draw();notify()}
 function pick(id,item,t=timeline.current()){
  track.value=id;selected=item;time.dataset.manual=""
  options(value,defs[id][1]);time.value=(item?.time??t).toFixed(3)
  if(item)value.value=item.value
  power.value=item?.power??1;fade.value=item?.fade??.55
  $('keyPercent').textContent=Math.round(+power.value*100)+' %'
  $('keySet').textContent=item?'Ändern':'+ Setzen'
  $('keyDel').disabled=$('keyCopy').disabled=!item
  $('keyPaste').disabled=!clipboard||clipboard.id!==id
 }
 const list=()=>getData().tracks[track.value]
 function store(item,old){
  if(!Number.isFinite(item.time)||!Number.isFinite(item.fade))return
  remember()
  const array=list()
  if(old&&array.includes(old))array.splice(array.indexOf(old),1)
  const collision=array.findIndex(v=>Math.abs(v.time-item.time)<.001)
  if(collision>=0)array.splice(collision,1)
  array.push(item);array.sort((a,b)=>a.time-b.time)
  pick(track.value,item);change()
 }
 function draw(){
  root.replaceChildren()
  const length=timeline.duration()
  const data=getData()
  $('keyUndo').disabled=!back.length;$('keyRedo').disabled=!forward.length
  for(const [id,[label,actions]] of Object.entries(defs)){
   const row=document.createElement('div')
   row.className='strip'+(id===track.value?' current':'')+(data.mute[id]?' mute':'')
   const toggle=button(data.mute[id]?'○':'●','muteTrack'),title=button(label,'trackName')
   toggle.title=label+' ein- oder ausschalten'
   toggle.onclick=()=>{remember();data.mute[id]=!data.mute[id];change()}
   title.onclick=()=>{pick(id,null);draw()}
   const rail=document.createElement('div');rail.className='rail'
   const at=e=>{const box=rail.getBoundingClientRect();return clamp((e.clientX-box.x)/box.width)*length}
   rail.onpointerdown=e=>{
    if(e.target!==rail)return
    timeline.pause();const t=at(e);timeline.seek(t);pick(id,null,t);draw()
   }
   const events=data.tracks[id]
   events.forEach((v,i)=>{
    const b=button(actions[v.value],v===selected?'chosen':'')
    const end=events[i+1]?.time??length
    b.style.left=100*v.time/length+'%'
    b.style.width=Math.max(.4,100*(end-v.time)/length)+'%'
    b.title='Umschalt + Klick für neuen Keyframe · '+actions[v.value]+' · '+v.time.toFixed(2)+' s · '+Math.round(v.power*100)+' %'
    b.onpointerdown=e=>{
     e.stopPropagation()
     if(e.shiftKey){timeline.pause();timeline.seek(at(e));pick(id,null,at(e));draw();return}
     timeline.pause();pick(id,v);timeline.seek(v.time)
     const first=e.clientX
     b.setPointerCapture(e.pointerId)
     b.onpointermove=move=>{
      if(!b.hasPointerCapture(e.pointerId))return
      const t=clamp(v.time+(move.clientX-first)/rail.clientWidth*length,0,length)
      time.value=t.toFixed(3);b.style.left=100*t/length+'%';timeline.seek(t)
     }
     b.onpointerup=up=>{
      b.onpointermove=null;b.onpointerup=null
      if(Math.abs(up.clientX-first)>2)store({...v,time:+time.value},v)
      else draw()
     }
     b.onpointercancel=()=>draw()
    }
    b.onclick=e=>{if(!e.detail){pick(id,v);timeline.seek(v.time);draw()}}
    rail.append(b)
   })
   row.append(toggle,title,rail);root.append(row)
  }
 }
 time.oninput=()=>time.dataset.manual="yes"
 track.onchange=()=>{pick(track.value,null);draw()}
 power.oninput=()=>$('keyPercent').textContent=Math.round(+power.value*100)+' %'
 $('keySet').onclick=()=>store({time:clamp(+time.value,0,timeline.duration()),value:value.value,power:+power.value,fade:clamp(+fade.value,0,60)},selected)
 $('keyCopy').onclick=()=>{if(selected){clipboard={id:track.value,item:{...selected}};$('keyPaste').disabled=false}}
 $('keyPaste').onclick=()=>{if(clipboard?.id===track.value)store({...clipboard.item,time:timeline.current()})}
 $('keyDel').onclick=()=>{if(selected&&list().includes(selected)){remember();list().splice(list().indexOf(selected),1);pick(track.value,null);change()}}
 $('keyUndo').onclick=()=>recall(back,forward);$('keyRedo').onclick=()=>recall(forward,back)
 window.addEventListener('keydown',e=>{
  if(root.hidden||!timeline.open()||e.altKey||e.isComposing||e.target.closest?.('input,textarea,select,[contenteditable],dialog')||document.querySelector('dialog[open]'))return
  const key=e.ctrlKey||e.metaKey?{KeyX:'Cut',KeyC:'Copy',KeyV:'Paste',KeyZ:e.shiftKey?'Redo':'Undo',KeyY:'Redo'}[e.code]:e.code==='Delete'?'Del':null
  if(!key)return
  e.preventDefault();e.stopImmediatePropagation()
  if(e.repeat)return
  if(key==='Cut'){$('keyCopy').click();$('keyDel').click()}
  else $('key'+key).click()
 },true)
 function reset(){back.length=forward.length=0;clipboard=null;pick('face',null);draw()}
 reset()
 return {draw,reset,remember,deselect(){pick(track.value,null);draw()},update(){
  if(!root.hidden){
   root.style.setProperty('--playhead',100*timeline.current()/timeline.duration()+'%')
   if(!selected&&document.activeElement!==time&&time.dataset.manual!=='yes')time.value=timeline.current().toFixed(3)
  }
 }}
}
