import * as T from 'three'
import {guests} from './saloon-guests.js'
import {choir} from './saloon-choir.js'
import {beatAt} from './rhythm.mjs'
import {createArticulation} from './articulation.mjs'
import {responses,grid} from './western-score.js'
const smooth=T.MathUtils.smoothstep
export function answer(t){
 for(const [a,b] of responses){
  if(t<a-.06)break
  if(t<b+.055)return smooth(t,a-.06,a+.035)*(1-smooth(t,b-.04,b+.055))
 }
 return 0
}
export async function company(loader,room){
 const crowd=new T.Group()
 const [patrons,pair]=await Promise.all([guests(loader,crowd),choir(loader,crowd)])
 room.add(crowd)
 return {crowd,animate(t,beat,energy,reply){
  patrons(t,beat,energy)
  pair(t,beat,reply*energy)
 }}
}
export function westernShow(hero,cast,frames){
 const articulation=createArticulation()
 let prev=-1
 return (t,dt)=>{
  if(t<prev||t-prev>.2)articulation.reset()
  prev=t
  const beat=beatAt(grid,t),reply=answer(t)
  const f=typeof frames==="function"?frames(t):frames[Math.round(t*44100/1024)]
  const {level,visemes}=articulation.sample((f?.[2]||0)*(1-reply),f?.slice(3)||[],dt,.009,2.8)
  const blink=Math.exp(-(((t%3.87-2.8)/.069)**2))
  Object.assign(visemes,{'blink.L':blink,'blink.R':blink,smile:.12+.23*reply,browRaise:.1+.22*level,gazeLR:.22*Math.sin(t*.83)})
  const energy=Math.min(1,(f?.[2]||0)*8)
  cast.animate(t,beat,energy,reply)
  const q=new T.Quaternion().setFromEuler(new T.Euler(-.053*Math.sin(t*1.56)-.09*reply,.21*Math.sin(t*1.16),.055*Math.cos(t*2.15)))
  hero.pose(q,0,visemes,Object.fromEntries(Object.keys(visemes).map(k=>[k,k])),(t>53.25&&t<67.37||t>134&&t<148)?'Groove':'Sing',{beat,level,genre:'Rock',vocalOnly:true,showMic:true},dt)
 }
}
export function angle(camera,t,id){
 const s=Math.sin(t*.43),u=Math.sin(t*.26)
 const [x,y,z,tx,ty,tz,f]=[
  [-.52+.55*s,1.66+.22*u,5.75+.32*u,.12,1.97,-1.2,45],
  [.38*s,1.59+.09*u,1.67+.1*u,0,1.49,0,37],
  [.38*s,4.76+.06*u,-.67,0,4.57,-3.28,30],
  [1.68+.12*s,1.57,3.24,2.95,1.37,1.03,34],
  [-1.34+.23*s,1.38,1.71,-2.82,1,-1.15,41],
  [1.25+.29*u,1.37,2.7+.35*s,0,1.15,0,37],
  [-1.19+.23*u,1.4,2.72,0,1.2,0,36],
  [.02,1.2,3.91+.48*s,0,1.01,0,33],
  [1.71+.16*s,1.56,1.87,2.32,1.364,.28,32]
 ][id]
 camera.position.set(x,y,z);camera.lookAt(tx,ty,tz);camera.fov=f;camera.updateProjectionMatrix()
}
