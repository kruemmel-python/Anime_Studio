import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {windSolver} from './wind.js'
import {createSinger} from '../singer.js'
import {choices,fields,recipe,design,register,generate} from './model.js'

const looks=[
 {name:'Nova'},
 {name:'Kaito',hair:'short',top:'tank',bottom:'pants',bust:0,shoulders:115,muscle:117,waist:108,jaw:110,skin:'#b97852',hairColor:'#132331',iris:'#dea354',lip:'#8c433a',accessory:'headphones',collar:'none',accent:'#00cada'},
 {name:'Yuki',hair:'pony',hairColor:'#d6c6ee',iris:'#ab4991',topColor:'#742650',bottomColor:'#401938',accessory:'cat',prop:'wand',accent:'#ffcf6a'},
 {name:'Lina',style:'studio',hair:'long',hairColor:'#773c22',top:'shirt',bottom:'shorts',shoes:'sneakers',topColor:'#177571',accessory:'glasses',collar:'none',prop:'rose'}
]
export function actorConfig(p){
 const f=p.height/177
 return {name:p.name,focus:1.65*f,mouth:[0,1.596*f,.101*f]}
}
export function installCreator(picker,change){
 const dialog=document.createElement('dialog')
 dialog.id='creator'
 dialog.innerHTML=`<h2>Charakterstudio <button id="ccClose" aria-label="Schließen">×</button></h2>
 <div class="ccLayout"><div class="ccStage"><div class="ccViews"><label>Wind <input type="range" id="ccWind" value=".35" min="0" max="1" step=".01"></label><button data-view="0">Figur</button><button data-view="1">Gesicht</button><button data-view="2">Profil</button><button data-view="3">Hinten</button><button id="ccDance">Tanzen</button></div></div>
 <div class="ccInspector"><label>Vorlage<select id="ccPreset"></select></label><label>Name<input id="ccName" maxlength="32"></label>
 <div class="ccTabs"></div><div class="ccFields"></div>
 <div class="ccFiles"><button id="ccRead">Öffnen</button><input id="ccFile" type="file" accept=".krythchar" hidden><button id="ccWrite">.krythchar</button><button id="ccGLB">GLB</button></div>
 <div role="status" id="ccNote"></div><button id="ccUse">Als neue Figur übernehmen</button></div></div>`
 document.body.append(dialog)
 const $=sel=>dialog.querySelector(sel),stage=$('.ccStage'),preset=$('#ccPreset'),name=$('#ccName'),note=$('#ccNote')
 let wind,p=recipe(),renderer,camera,orbit,scene,model,pose,timer,last,dance=false,view=0,frame,tab='Stil',time=0
 const clock=new T.Quaternion()
 function dispose(){
  model?.removeFromParent()
  model?.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.skeleton?.dispose();o.material.map?.dispose();o.material.dispose()}})
  model=pose=null
 }
 function frameView(v){
  view=v
  const h=p.height/177,y=(v?1.62:.795)*h
  orbit.target.set(0,y,0)
  const dist=Math.max(v?.77:3.86,(v?.48:2.2)/camera.aspect)*h
  camera.position.set(v===2?dist:0,y,v===2?0:v===3?-dist:dist)
  orbit.update()
  for(const btn of dialog.querySelectorAll('[data-view]'))btn.classList.toggle('chosen',+btn.dataset.view===v)
 }
 function resize(){
  if(!dialog.open||!renderer)return
  camera.aspect=stage.clientWidth/stage.clientHeight
  camera.updateProjectionMatrix();renderer.setSize(stage.clientWidth,stage.clientHeight,false)
  frameView(view)
 }
 new ResizeObserver(resize).observe(stage)
 function draw(now){
  if(!dialog.open)return
  const dt=Math.min(.06,(now-last)/1000);last=now;time+=dt
  pose?.(clock,0,dance?'Groove':'Idle',{beat:time*2,level:0},dt)
  if(model)wind(dt,p.wind,time)
  if(model)model.traverse(m=>{
   if(m.name==='VocalHeadset')m.visible=false
   const d=m.morphTargetDictionary
   if(d)for(const side of ['Left','Right']){
    const i=d['eyeBlink'+side]
    if(i!=null)m.morphTargetInfluences[i]=Math.max(0,1-Math.abs(time%4-3)*10)
   }
  })
  renderer.render(scene,camera)
  frame=requestAnimationFrame(draw)
 }
 function setup(){
  if(renderer)return
  renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  renderer.setPixelRatio(Math.min(1.5,devicePixelRatio))
  stage.prepend(renderer.domElement)
  scene=new T.Scene();camera=new T.PerspectiveCamera(36,1,.025,20)
  orbit=new OrbitControls(camera,renderer.domElement);orbit.minDistance=.32;orbit.maxDistance=8
  const key=new T.DirectionalLight(0xffe6d9,1.85),rim=new T.DirectionalLight(0xb2cfff,2.4)
  key.position.set(3,5,4);rim.position.set(-4,3,-4)
  scene.add(key,rim,new T.HemisphereLight(0xfffaff,0xbbaccf,1.72))
  const floor=new T.Mesh(new T.CylinderGeometry(.63,.67,.06,72),new T.MeshStandardMaterial({color:0x39314e}))
  floor.position.y=-.035;scene.add(floor)
 }
 function build(){
  clearTimeout(timer);dispose()
  model=generate(p);scene.add(model)
  wind=windSolver(model);pose=createSinger(model,'creator',actorConfig(p))
 }
 function controls(){
  const box=$('.ccFields');box.replaceChildren()
  for(const [k,[label,min,max]] of Object.entries(fields[tab])){
   const row=document.createElement('label'),list=choices[k]
   row.textContent=label
   const el=document.createElement(list?'select':'input');el.name=k
   if(list)list.forEach((v,i)=>el.add(new Option(fields[tab][k][i+1],v)))
   else if(typeof min==='number'){el.type='range';el.min=min;el.max=max;el.title=p[k]}
   else el.type='color'
   el.value=p[k]
   if(el.type==='range')row.firstChild.textContent=label+' · '+p[k]
   el.oninput=()=>{
    p[k]=el.type==='range'?el.valueAsNumber:el.value
    if(el.type==='range'){el.title=p[k];row.firstChild.textContent=label+' · '+p[k]}
    clearTimeout(timer);timer=setTimeout(()=>{build();if(k==='height')frameView(view)},95)
   }
   row.append(el);box.append(row)
  }
  for(const b of $('.ccTabs').children)b.classList.toggle('chosen',b.textContent===tab)
 }
 function load(data){
  p=recipe(data);name.value=p.name;$('#ccWind').value=p.wind;controls();build();frameView(view)
  note.textContent='Mit der Maus drehen und zoomen.'
 }
 for(const key of Object.keys(fields)){
  const b=document.createElement('button');b.textContent=key
  b.onclick=()=>{tab=key;controls();frameView(tab==='Gesicht'?1:0)}
  $('.ccTabs').append(b)
 }
 for(const b of dialog.querySelectorAll('[data-view]'))b.onclick=()=>frameView(+b.dataset.view)
 $('#ccDance').onclick=e=>{dance=!dance;e.target.classList.toggle('chosen',dance);frameView(0)}
 $('#ccClose').onclick=()=>dialog.close()
 preset.onchange=()=>load(design(preset.value)||looks[+preset.value])
 name.oninput=()=>p.name=name.value
 $('#ccWind').oninput=e=>p.wind=e.target.valueAsNumber
 document.getElementById('ccOpen').onclick=()=>{
  if(picker.disabled)return
  preset.replaceChildren()
  looks.forEach((v,i)=>preset.add(new Option(v.name+' · '+(v.style?'Studio':'Anime'),i)))
  for(const o of picker.options)if(design(o.value))preset.add(new Option(o.text,o.value))
  preset.value=design(picker.value)?picker.value:'0'
  dialog.showModal();setup();resize();preset.onchange()
  last=performance.now();frame=requestAnimationFrame(draw)
 }
 dialog.onclose=()=>{cancelAnimationFrame(frame);clearTimeout(timer);dispose();renderer?.clear()}
 $('#ccUse').onclick=async e=>{
  const id='kr-'+crypto.randomUUID(),b=e.currentTarget
  b.disabled=true
  try{
   register(id,p,true)
   await change(id)
   if(picker.value!==id)throw Error('Figur konnte nicht geladen werden.')
   dialog.close()
  }catch(err){note.textContent=err.message}finally{b.disabled=false}
 }
 $('#ccRead').onclick=()=>$('#ccFile').click()
 $('#ccFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  try{
   if(file.size>32768)throw Error()
   const data=JSON.parse(await file.text())
   if(data.krythchar!==1||!data.design?.name)throw Error()
   preset.selectedIndex=-1;load(data.design)
  }catch{note.textContent='Ungültige KRYTH-Charakterdatei.'}
 }
 async function save(format){
  const copy=recipe(p)
  try{
   const bytes=format==='glb'?await new GLTFExporter().parseAsync(generate(copy),{binary:true}):new TextEncoder().encode(JSON.stringify({krythchar:1,design:copy}))
   const path=await window.studio.saveCharacter(copy.name,format,new Uint8Array(bytes))
   note.textContent=path?'Gespeichert · '+path:'Speichern abgebrochen'
  }catch(e){note.textContent=e.message}
 }
 $('#ccWrite').onclick=()=>save('krythchar')
 $('#ccGLB').onclick=()=>save('glb')
}

