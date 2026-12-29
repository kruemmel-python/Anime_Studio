import {createBody} from './body.js'
import {createHair} from './hair.js'
import {createHead} from './head.js'
import {addAccessories} from './accessories.js'

export const fields={
 Stil:{style:['Stil','Anime','Studio'],height:['Größe in cm',150,200,177],shoulders:['Schultern',75,125,100],waist:['Taille',75,125,95],hips:['Hüfte',75,125,105],muscle:['Muskulatur',75,125,95],bust:['Brust',0,100,50],skin:['Haut','#efb28c']},
 Gesicht:{eyeSize:['Augengröße',75,125,105],iris:['Iris','#22899a'],jaw:['Kiefer',75,125,95],nose:['Nase',75,125,92],lips:['Lippen',75,125,100],lip:['Lippenfarbe','#bc5268'],hair:['Frisur','Bob','Lang','Kurz','Pferdeschwanz','Ohne'],hairColor:['Haarfarbe','#381e44']},
 Outfit:{top:['Oberteil','Jacke','Shirt','Top'],topColor:['Oberteilfarbe','#293755'],bottom:['Unterteil','Rock','Hose','Shorts'],bottomColor:['Unterteilfarbe','#252138'],shoes:['Schuhe','Stiefel','Sneaker'],shoeColor:['Schuhfarbe','#35253d']},
 Extras:{collar:['Kragen','Schleife','Schal','Krawatte','Ohne'],accessory:['Kopfschmuck','Ohne','Brille','Katzenohren','Kopfhörer','Krone'],prop:['In der Hand','Ohne','Fächer','Zauberstab','Tasche','Rose'],accent:['Akzentfarbe','#ff607c']}
}
export const choices={style:['anime','studio'],hair:['bob','long','short','pony','none'],top:['jacket','shirt','tank'],bottom:['skirt','pants','shorts'],shoes:['boots','sneakers'],collar:['bow','scarf','tie','none'],accessory:['none','glasses','cat','headphones','crown'],prop:['none','fan','wand','bag','rose']}
export function recipe(raw={}){
 const p={name:String(raw.name||'Nova').trim().slice(0,32)||'Nova',wind:Number.isFinite(raw.wind)?Math.max(0,Math.min(1,raw.wind)):.28}
 for(const group of Object.values(fields))for(const [k,[,a,b,c]] of Object.entries(group)){
  const v=raw[k],list=choices[k]
  p[k]=list?(list.includes(v)?v:list[0]):typeof a==='number'?Math.max(a,Math.min(b,Number.isFinite(v)?v:c)):/^#[0-9a-f]{6}$/i.test(v)?v:a
 }
 return p
}
export function generate(raw){
 const p=recipe(raw)
 for(const key of ['shoulders','waist','hips','muscle','bust','eyeSize','jaw','nose','lips'])p[key]/=100
 const model=createBody(p),head=model.getObjectByName('Head')
 head.add(createHead(p),createHair(p))
 addAccessories(model,p)
 model.scale.setScalar(p.height/177)
 model.updateMatrixWorld(true)
 return model
}
export const creatorId=id=>/^kr-[a-f0-9-]{36}$/.test(id)
const store='kryth-creator-v1'
const library=new Map()
export const design=id=>library.get(id)
export function register(id,p,persist=false){
 if(!creatorId(id)||!p||typeof p!=='object')throw Error('Ungültiger Charakter')
 const clean=recipe(p),picker=document.getElementById('character')
 if(library.has(id)){
  if(JSON.stringify(library.get(id))!==JSON.stringify(clean))throw Error('Figuren-ID bereits vergeben')
  return
 }
 if(persist)localStorage.setItem(store,JSON.stringify([...library,[id,clean]]))
 library.set(id,clean)
 picker.add(new Option('✦ '+clean.name,id))
}
export function initLibrary(){
 try{for(const [id,p] of JSON.parse(localStorage.getItem(store)||'[]'))register(id,p)}
 catch(e){console.warn('Figurenbibliothek',e)}
}

