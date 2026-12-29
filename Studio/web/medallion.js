import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {STLExporter} from 'three/addons/exporters/STLExporter.js'
import {analyze,buildRelief} from './medallion-core.mjs'
import {valid,selected,worn,equip,makeNecklace,defaults} from './necklace.js'

const ui=document.createElement('dialog')
ui.id='medal'
const slider=(key,name,min,max,value,step,unit='')=>`<label>${name}<output></output><input type="range" min="${min}" max="${max}" step="${step}" name="${key}" value="${value}" data-unit="${unit}"></label>`
ui.innerHTML=`<h2>Medaillon <span>Bild in ein 3D-Relief umwandeln</span><button aria-label="Schließen" id="medClose">×</button></h2>
<div class="medLayout">
<div class="medStage">
<div class="medEmpty"><strong>Bild hier ablegen</strong>PNG, JPG oder WebP · möglichst frontal</div>
<div class="medBar" hidden><button id="medFace">Vorne</button><button id="medSide">Profil</button><button id="medBack">Rückseite</button></div>
</div>
<div class="medTools">
<button id="medChain">Halskette anpassen oder GLB laden …</button>
<div class="medRow"><img class="medThumb" alt="Vorlage" hidden><button id="medChoose" class="medPrimary">Bild wählen und Mesh erzeugen</button></div>
<input type="file" id="medFile" accept="image/png,image/jpeg,image/webp,image/bmp,image/avif" hidden>
<fieldset disabled>
<div class="medRow"><label>Kontur<select name="form"><option value="auto">Automatisch</option><option value="circle">Kreis</option><option value="oval">Oval</option></select></label>
<label>Details<select name="rings"><option value="88">Entwurf</option><option value="160" selected>Fein</option><option value="256">Sehr fein</option></select></label></div>
<div class="medRow"><label>Oberfläche<select name="finish"><option value="image">Originalbild</option><option value="gold">Gold</option><option value="silver">Silber</option><option value="clay">Gips</option></select></label>
<label>Prägung<select name="invert"><option value="0">Hell erhöht</option><option value="1">Dunkel erhöht</option></select></label></div>
${slider('width','Breite',15,150,50,1,' mm')}
${slider('base','Grundstärke',1,10,3,.1,' mm')}
${slider('depth','Reliefhöhe',0,5,1.1,.05,' mm')}
${slider('smooth','Glättung',0,10,2,1)}
<details><summary>Ausschnitt korrigieren</summary>
${slider('zoom','Bildgröße',50,220,100,1,' %')}
${slider('dx','Ausschnitt horizontal',-50,50,0,1,' %')}
${slider('dy','Ausschnitt vertikal',-50,50,0,1,' %')}
</details>
<div class="medRow"><button id="medGlb" class="medPrimary">GLB speichern</button><button id="medStl">STL speichern</button></div>
<button id="medWear" class="medPrimary">Als Halskette anlegen</button>
</fieldset>
<p class="medNote">GLB enthält bei „Originalbild“ die Farbtextur. STL enthält nur Geometrie in mm. Die Tiefe wird aus der Helligkeit geschätzt.</p></div></div>
<div class="medStatus" role="status">Die Umwandlung erfolgt lokal. Am besten eignet sich ein einfarbiger oder transparenter Hintergrund.</div>`
document.body.appendChild(ui)
const $=q=>ui.querySelector(q),area=$('.medStage'),status=$('.medStatus'),fields=$('fieldset'),pick=$('#medFile'),choose=$('#medChoose')
let renderer,scene,camera,orbit,mesh,tex,src,name,timer,busy=false,session=0
function draw(){if(renderer&&ui.open)renderer.render(scene,camera)}
function size(){
 if(!renderer||!area.clientWidth)return
 camera.aspect=area.clientWidth/area.clientHeight
 camera.updateProjectionMatrix()
 renderer.setSize(area.clientWidth,area.clientHeight,false)
 draw()
}
new ResizeObserver(size).observe(area)
function view(x,y,z){
 orbit.target.set(0,0,0)
 camera.position.set(x,y,z).normalize().multiplyScalar(3.55)
 orbit.update();draw()
}
function setup(){
 if(renderer)return
 renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
 renderer.setPixelRatio(Math.min(2,devicePixelRatio))
 area.prepend(renderer.domElement)
 camera=new T.PerspectiveCamera(39,1,.01,100)
 scene=new T.Scene()
 const env=new RoomEnvironment(),pm=new T.PMREMGenerator(renderer)
 scene.environment=pm.fromScene(env,.04).texture
 pm.dispose();env.dispose()
 scene.environmentIntensity=.75
 const key=new T.DirectionalLight(0xfff6e8,1.65);key.position.set(-3,4,5);scene.add(key,new T.HemisphereLight(0xf4f7ff,0xa49a8d,.65))
 orbit=new OrbitControls(camera,renderer.domElement);orbit.enablePan=false;orbit.minDistance=.5;orbit.maxDistance=10
 orbit.addEventListener('change',draw);view(.32,.08,1);size()
}
function remove(){
 if(mesh){scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();mesh=null}
}
function rebuild(){
 clearTimeout(timer)
 if(!src||!ui.open)return
 const opt={}
 for(const input of fields.querySelectorAll('[name]'))opt[input.name]=['finish','form'].includes(input.name)?input.value:Number(input.value)
 for(const k of ['zoom','dx','dy'])opt[k]/=100
 const data=buildRelief(src,opt),geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(data.position,3))
 geo.setAttribute('uv',new T.BufferAttribute(data.uv,2))
 geo.setIndex(new T.BufferAttribute(data.index,1));geo.computeVertexNormals();geo.computeBoundingBox()
 const dims=geo.boundingBox.getSize(new T.Vector3())
 const image=opt.finish==='image',clay=opt.finish==='clay'
 const material=new T.MeshStandardMaterial({
  map:image?tex:null,
  color:({gold:0xffbd56,silver:0xd9e1eb,clay:0xbab5af})[opt.finish]??0xffffff,
  metalness:image ? .18 : clay ? 0 : .85,
  roughness:clay ? .84 : image ? .52 : .32,
  envMapIntensity:clay ? .24 : 1
 })
 remove();mesh=new T.Mesh(geo,material);mesh.name='KRYTH Medaillon'
 mesh.scale.setScalar(2/Math.max(dims.x,dims.y));scene.add(mesh);draw()
 status.textContent=(opt.form==='auto'?(src.found?'Kontur erkannt':'Oval als Ersatzform'):'Manuelle Form')+'   ·   '+[dims.x,dims.y,dims.z].map(x=>(x*1000).toFixed(1).replace('.',',')).join(' × ')+' mm   ·   '+(data.index.length/3).toLocaleString('de-DE')+' Dreiecke   ·   Ziehen zum Drehen, Mausrad zum Zoomen'
}
function label(){
 for(const el of fields.querySelectorAll('input')){
  el.previousElementSibling.textContent=el.value.replace('.',',')+el.dataset.unit
  el.style.setProperty('--pct',(el.value-el.min)*100/(el.max-el.min)+'%')
 }
}
function lock(on){busy=on;fields.disabled=on||!src;choose.disabled=on}
async function load(file){
 if(!file||busy)return
 const token=++session
 lock(true);status.textContent='Kontur und Relief werden berechnet …'
 let bitmap
 try{
  bitmap=await createImageBitmap(file)
  if(token!==session||!ui.open)return
  if(Math.min(bitmap.width,bitmap.height)<16)throw Error('Das Bild ist zu klein.')
  setup()
  const ratio=Math.min(1,2048/Math.max(bitmap.width,bitmap.height))
  const w=Math.max(2,Math.round(bitmap.width*ratio)),h=Math.max(2,Math.round(bitmap.height*ratio))
  if(Math.min(w,h)<16)throw Error('Bitte ein weniger schmales Bild wählen.')
  const canvas=document.createElement('canvas');canvas.width=Math.round(w/.96);canvas.height=h
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(bitmap,0,0,w,h)
  const pixels=ctx.getImageData(0,0,w,h),next=analyze(pixels)
  let warm=0
  for(let i=0;i<pixels.data.length;i+=64)warm+=pixels.data[i]-pixels.data[i+2]
  ctx.globalCompositeOperation='destination-over'
  ctx.fillStyle=warm*16/(w*h)>9?'#9b6828':'#77787b';ctx.fillRect(0,0,canvas.width,h)
  tex?.dispose();tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  src=next;name=file.name.replace(/\.[^.]+$/,'')
  const thumb=$('.medThumb')
  if(thumb.src)URL.revokeObjectURL(thumb.src)
  thumb.src=URL.createObjectURL(file);thumb.hidden=false
  $('.medBar').hidden=false;$('.medEmpty').hidden=true
  choose.textContent='Anderes Bild wählen'
  for(const el of fields.querySelectorAll('input'))el.value=el.defaultValue
  for(const el of fields.querySelectorAll('select'))el.value=el.querySelector('[selected]')?.value??el.options[0].value
  label();view(.27,.08,1);rebuild()
 }catch(e){status.textContent='Bild konnte nicht verarbeitet werden. '+e.message}
 finally{bitmap?.close();lock(false)}
}
async function save(ext){
 if(!mesh||busy)return
 rebuild();lock(true)
 status.textContent='Export wird erstellt …'
 try{
  const item=new T.Mesh(mesh.geometry,mesh.material);item.name=mesh.name
  let bytes
  if(ext==='glb')bytes=new Uint8Array(await new GLTFExporter().parseAsync(item,{binary:true}))
  else{
   item.scale.setScalar(1000);item.updateMatrixWorld(true)
   bytes=new Uint8Array(new STLExporter().parse(item,{binary:true}).buffer)
  }
  const file=await window.studio.saveMedallion(name,ext,bytes)
  status.textContent=file?'Gespeichert unter '+file:'Speichern abgebrochen.'
 }catch(e){status.textContent='Export fehlgeschlagen. '+e.message}
 finally{lock(false)}
}
fields.oninput=()=>{label();clearTimeout(timer);timer=setTimeout(rebuild,130)}
$('#medGlb').onclick=()=>save('glb');$('#medStl').onclick=()=>save('stl')
$('#medFace').onclick=()=>view(0,0,1);$('#medSide').onclick=()=>view(1,0,.07);$('#medBack').onclick=()=>view(0,0,-1)
choose.onclick=$('.medEmpty').onclick=()=>pick.click()
pick.onchange=()=>{load(pick.files[0]);pick.value=''}
area.ondragover=e=>{e.preventDefault();area.classList.add('over')}
area.ondragleave=()=>area.classList.remove('over')
area.ondrop=e=>{e.preventDefault();area.classList.remove('over');load(e.dataTransfer.files[0])}
label()
document.getElementById('medOpen').onclick=()=>{ui.showModal();size();if(src)rebuild()}
$('#medClose').onclick=()=>{if(!busy)ui.close()}
ui.oncancel=e=>{if(busy)e.preventDefault()}
ui.onclose=()=>{clearTimeout(timer);session++}

// Keep the stage interactive while adjusting the fit.
const panel=document.createElement('section'),actor=document.getElementById('character')
panel.id='neckSettings';panel.hidden=true
panel.innerHTML=`<h3>Halskette <button id="neckClose" aria-label="Schließen">×</button></h3>
<strong></strong><p role="status"></p>
<button id="neckLoad">Medaillon-GLB laden</button>
<input hidden type="file" accept=".glb" id="neckFile">
<fieldset><label>Glieder<select name="metal"><option value="gold">Gold</option><option value="silver">Silber</option><option value="black">Schwarz</option></select></label>
${slider('length','Hängetiefe',100,265,185,1,' mm')}
${slider('gap','Abstand zur Kleidung',-30,65,5,1,' mm')}
${slider('size','Medaillongröße',50,220,115,1,' %')}
${slider('motion','Schwung',0,150,85,1,' %')}
<div><button id="neckReset">Zurücksetzen</button><button id="neckRemove">Ablegen</button></div></fieldset>
<small>Mit „Projekt → Speichern“ bleibt die Kette für diese Figur erhalten.</small>`
document.body.append(panel)
const find=q=>panel.querySelector(q),input=find('#neckFile')
function refresh(){
 const id=selected(),part=worn(id)
 find('strong').textContent=actor.selectedOptions[0]?.textContent
 find('p').textContent=!valid(id)?'Bitte eine Figur mit Körper auswählen.':part?'Kette angelegt':'Wähle ein in KRYTH erstelltes Medaillon.'
 find('#neckLoad').disabled=!valid(id)||busy
 find('fieldset').hidden=!part
 for(const el of panel.querySelectorAll('[name]')){
  el.value=(part?.settings||defaults)[el.name]
  if(el.type==='range')el.previousElementSibling.textContent=el.value+el.dataset.unit
 }
}
panel.oninput=e=>{
 const el=e.target,part=worn(selected())
 if(!part||!el.name)return
 part.settings[el.name]=el.type==='range'?el.valueAsNumber:el.value
 refresh()
}
function showPanel(){ui.close();panel.hidden=false;refresh()}
$('#medChain').onclick=()=>{if(!busy)showPanel()}
find('#neckClose').onclick=()=>panel.hidden=true
find('#neckReset').onclick=()=>{const p=worn(selected());if(p)Object.assign(p.settings,defaults);refresh()}
find('#neckRemove').onclick=()=>{equip(selected(),null);refresh()}
find('#neckLoad').onclick=()=>input.click()
actor.addEventListener('change',()=>{if(!panel.hidden)refresh()})
document.getElementById('medOpen').addEventListener('click',()=>panel.hidden=true)
document.addEventListener('click',e=>{if(e.target.closest('#projectMenu'))panel.hidden=true})
async function wear(file){
 if(busy)return
 const id=selected(),msg=ui.open?status:find('p')
 if(!valid(id)){msg.textContent='Bitte eine Figur mit Körper auswählen.';return}
 lock(true);find('#neckLoad').disabled=true
 msg.textContent='Halskette wird angepasst …'
 try{
  if(!file){
   rebuild()
   const item=new T.Mesh(mesh.geometry,mesh.material);item.name=mesh.name
   file=new File([await new GLTFExporter().parseAsync(item,{binary:true})],name+'.glb')
  }
  const part=await makeNecklace(file,worn(id)?.settings)
  if(id!==selected()){part.dispose();return}
  equip(id,part)
  if(ui.open)showPanel()
  else refresh()
 }catch(e){msg.textContent=e.message}
 finally{lock(false);find('#neckLoad').disabled=!valid(selected())}
}
$('#medWear').onclick=()=>wear()
input.onchange=()=>{if(input.files.length)wear(input.files[0]);input.value=''}

