import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {lightingAt,finite,clamp,lerp} from './director-plan.mjs'

function lightFrame(o){
 const event=o.tracks?.light
 const current=lightingAt(o),power=clamp(finite(event?.powerTarget,.74))
 if(!event||event.mix>=1)return current&&{...current,power}
 const old=lightingAt({...o,light:event.prev?.value||'off',lightStart:event.prev?.time,lightEnd:event.time})
 if(!current&&!old)return null
 const a=old||current,b=current||old,mix=event.mix
 const color=k=>new T.Color(a[k]).lerp(new T.Color(b[k]),mix)
 return {key:mix<.5?a.key:b.key,from:color('from'),rim:color('rim'),haze:color('haze'),
  power:lerp(old?event.prev.power:0,current?power:0,mix),
  sun:lerp(a.sun,b.sun,mix),sky:a.sky||b.sky,
  orb:lerp(old?.sky?1:0,current?.sky?1:0,mix),gain:lerp(a.gain,b.gain,mix)}
}

function mirror(){
 const shader=Reflector.ReflectorShader
 const ground=new Reflector(new T.PlaneGeometry(16,15),{
  textureWidth:768,textureHeight:512,multisample:0,clipBias:.001,
  shader:{...shader,fragmentShader:shader.fragmentShader
   .replace('vec4 base = texture2DProj( tDiffuse, vUv );',`
    vec2 uv=vUv.xy/vUv.w;
    float warp=.0012*sin(uv.y*620.)+.0006*cos(uv.y*481.);
    vec2 d=vec2(.0009,.0063);
    vec4 base=texture2D(tDiffuse,uv+vec2(warp,0.))*.40;
    base+=(texture2D(tDiffuse,uv+d)+texture2D(tDiffuse,uv-d))*.21;
    base+=(texture2D(tDiffuse,uv+d*2.)+texture2D(tDiffuse,uv-d*2.))*.09;
   `)
   .replace('vec4( blendOverlay( base.rgb, color ), 1.0 )','vec4(base.rgb,.215)')
  }
 })
 ground.material.transparent=true;ground.material.depthWrite=false
 ground.rotation.x=-Math.PI*.5;ground.position.y=.008
 ground.renderOrder=-2
 return ground
}
function sunrise(){
 const c=document.createElement('canvas');c.width=c.height=256
 const ctx=c.getContext('2d'),g=ctx.createRadialGradient(128,128,0,128,128,128)
 for(const [p,a] of [[0,1],[.146,1],[.154,.58],[.25,.25],[.59,.07],[1,0]])g.addColorStop(p,'rgba(255,255,255,'+a+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,256,256)
 const orb=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),blending:T.AdditiveBlending,depthWrite:false,transparent:true}))
 orb.scale.setScalar(2.84);return orb
}
export function createLight(renderer){
 const group=new T.Group()
 group.name='Regie · Bühnenlicht'
 const key=new T.DirectionalLight(),rim=new T.PointLight(0xffffff,1,7,2)
 const shadow=new T.Mesh(new T.PlaneGeometry(14,12),new T.ShadowMaterial({opacity:.34,transparent:true,depthWrite:false}))
 shadow.rotation.x=-Math.PI/2;shadow.position.y=.009;shadow.receiveShadow=true
 group.add(key,key.target,rim,shadow)
 key.shadow.mapSize.set(1024,1024)
 Object.assign(key.shadow.camera,{left:-3.85,right:3.85,top:3.45,bottom:-3.45,near:.1,far:16})
 key.shadow.camera.updateProjectionMatrix()
 key.shadow.normalBias=.008;key.shadow.bias=-.0002
 let sun,reflection
 const cached=new Map()
 function restoreCasters(){
  for(const [actor,list] of cached)for(const [mesh,cast,receive] of list){
   mesh.castShadow=cast;mesh.receiveShadow=receive
  }
  cached.clear()
 }
 function cast(actors){
  if(Array.from(cached.keys()).some(a=>!actors.includes(a)))restoreCasters()
  for(const actor of actors)if(actor&&!cached.has(actor)){
   const list=[]
   actor.traverse(mesh=>{
    if(!mesh.isMesh||mesh.isSprite)return
    list.push([mesh,mesh.castShadow,mesh.receiveShadow])
    mesh.castShadow=true;mesh.receiveShadow=true
   })
   cached.set(actor,list)
  }
 }
 function update(scene,o,center){
  const light=lightFrame(o),amount=light?.power??0,shadows=!!o.shadows
  group.visible=!!(light||shadows||o.reflections)
  if(o.reflections&&!reflection){reflection=mirror();group.add(reflection)}
  if(reflection)reflection.visible=!!o.reflections
  if(light?.sky&&!sun){sun=sunrise();group.add(sun)}
  if(sun){
   sun.visible=!!light?.sky
   if(sun.visible){
    sun.position.set(-1.88+light.sun*.66,.5+light.sun*2.36,-2.61)
    sun.material.color.set(light.from)
    sun.material.opacity=amount*(light.orb??1)
   }
  }
  const theta=light?.key==='concert'?Math.sin(o.time*.72):-.7
  key.position.set(center.x+3.1*theta,1.22+4*(light?.sun??.7),center.z+2.6)
  key.target.position.copy(center);key.target.position.y=1
  key.color.set(light?.from??0xfff0de)
  key.intensity=(shadows?.37:0)+1.4*amount*(light?.gain??1)
  key.castShadow=shadows;shadow.visible=shadows
  rim.color.set(light?.rim??0x89bafa);rim.intensity=amount*9.2*(light?.gain??1)
  rim.position.set(center.x-1.42*theta,2.1,center.z-1.41)
  const priorFog=scene.fog,priorExposure=renderer.toneMappingExposure
  const wasShadows=renderer.shadowMap.enabled,previousAuto=renderer.shadowMap.autoUpdate
  const saved=[]
  if(shadows){
   renderer.shadowMap.enabled=true
   renderer.shadowMap.autoUpdate=true
   cast([o.actor,o.partner])
  }else if(cached.size)restoreCasters()
  if(light){
   renderer.toneMappingExposure=priorExposure*lerp(1,light.gain,amount)
   for(const lamp of scene.children){
    if(!lamp.isLight)continue
    saved.push([lamp,lamp.intensity])
    lamp.intensity*=lerp(1,.48+.26*light.gain,amount)
   }
  }
  const fog=o.weather==='fog'?clamp(finite(o.intensity,.64)):o.oldWeather==='fog'?o.oldAmount:0
  if(fog>0||light?.sky){
   const tint=new T.Color(light?.haze??0x51657d)
   scene.fog=new T.FogExp2(tint,Math.max(fog*.14,light?.sky?.06*amount*(light.orb??1):0))
  }
  return ()=>{
   for(const [lamp,value] of saved)lamp.intensity=value
   renderer.toneMappingExposure=priorExposure
   scene.fog=priorFog
   renderer.shadowMap.enabled=wasShadows
   renderer.shadowMap.autoUpdate=previousAuto
  }
 }
 function dispose(){
  restoreCasters();group.removeFromParent()
  reflection?.geometry.dispose();reflection?.dispose()
  shadow.material.dispose();shadow.geometry.dispose()
  sun?.material.map.dispose();sun?.material.dispose();key.dispose();rim.dispose()
 }
 return {group,update,dispose,restoreCasters}
}
