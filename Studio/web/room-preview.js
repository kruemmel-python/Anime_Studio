import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rooms,makeRoom,disposeRoom,roomShadows} from './rooms.js'
import {mural} from './set-art.js'
const s=new T.Scene(),loader=new GLTFLoader()
s.background=new T.Color(0x0b1626)
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
r.setSize(640,320);r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.05
const cam=new T.PerspectiveCamera(33,2,.02,60)
s.add(new T.HemisphereLight(0xd8eaff,0x6977be,1.08))
function sun(c,x,y,z,intensity){const l=new T.DirectionalLight(c,intensity);l.position.set(x,y,z);s.add(l)}
sun(0xffead5,2,4,4,2.1);sun(0x87bdff,-4,1,2,1.1);sun(0x86ebff,-1,2,-3,3.8)
const light=new T.PointLight(0xd3c0ff,1.5,3);light.position.set(1,2,.75);s.add(light)
roomShadows(r,s)
const hero=(await loader.loadAsync('./Varek.glb')).scene
hero.traverse(o=>{if(o.isMesh&&'transmission' in o.material)o.material.transmission=0})
const sheet=document.createElement('canvas');sheet.width=1440;sheet.height=270*Math.ceil(Object.keys(rooms).length/3)
const ctx=sheet.getContext('2d')
let i=0
for(const [key,[country]] of Object.entries(rooms)){
 if(i&&!['crypt','ofrenda'].includes(key))await window.inspect.picture(key,mural(key).toDataURL('image/webp',.94))
 const room=await makeRoom(loader,key,'science_fiction')
 s.add(room);r.shadowMap.needsUpdate=true
 cam.position.set(0,1.7,3.15);cam.lookAt(0,1.56,0)
 r.render(s,cam)
 await window.inspect.picture('thumb-'+key,r.domElement.toDataURL('image/webp',.91))
 s.add(hero)
 cam.position.set(.15,1.724,1.88);cam.lookAt(0,1.668,0)
 r.render(s,cam)
 const x=i%3*480,y=Math.floor(i/3)*270
 ctx.fillStyle='#111320';ctx.fillRect(x,y,480,270);ctx.drawImage(r.domElement,x,y,480,240)
 ctx.font='bold 15px Arial';ctx.fillStyle='white';ctx.fillText(country,x+15,y+260)
 s.remove(room);s.remove(hero);disposeRoom(room);i++
}
await window.inspect.picture('overview',sheet.toDataURL())
await studio.snapshot('done')
