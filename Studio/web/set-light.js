import * as T from 'three'
// Bind-space finish: subtle grain, honed stone and fine vertical timber fibres.
const finish=`
float grainHash(vec3 v){
 v=fract(v*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);
}
float grain(vec3 v){
 vec3 i=floor(v);vec3 f=fract(v);f=f*f*(3.-2.*f);
 return mix(mix(mix(grainHash(i),grainHash(i+vec3(1,0,0)),f.x),mix(grainHash(i+vec3(0,1,0)),grainHash(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(grainHash(i+vec3(0,0,1)),grainHash(i+vec3(1,0,1)),f.x),mix(grainHash(i+vec3(0,1,1)),grainHash(i+1.),f.x),f.y),f.z);
}
`
export function surface(m,kind){
 m.customProgramCacheKey=()=> 'studio-finish-'+kind
 m.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 wp;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;')
  const texture={
   wood:'vec3 f=wp*vec3(63.,2.2,51.);float n=grain(f+grain(wp*3.)*2.7);diffuseColor.rgb*=.71+.34*n+.15*grain(f*4.);',
   stone:'float n=grain(wp*7.)*.28+grain(wp*28.)*.21+grain(wp*170.)*.17;diffuseColor.rgb*=.65+n;',
   floor:`vec2 tile=wp.xz*1.7;float line=min(abs(fract(tile.x)-.5),abs(fract(tile.y)-.5));
    float glow=pow(max(0.,1.-abs(abs(wp.x)-1.8)*1.3),4.)*.18;
    diffuseColor.rgb*=.65+.35*smoothstep(.002,.009,line);
    diffuseColor.rgb*=.22+.78*smoothstep(.04,.76,length(wp.xz*vec2(.8,2.1)));
    diffuseColor.rgb+=glow*vec3(.69,.43,.22)*smoothstep(.0,1.,-wp.z);`,
   metal:'diffuseColor.rgb*=.9+.17*grain(wp*vec3(4.,280.,6.));'
  }[kind]||''
  shader.fragmentShader='varying vec3 wp;\n'+finish+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+texture)
   .replace('#include <opaque_fragment>',`
   float highLight=pow(max(0.,1.-abs(wp.y-2.8)*.52),3.);
   float rimLight=pow(max(0.,1.-abs(abs(wp.x)-1.74)*1.52),2.)*pow(max(0.,1.-abs(wp.y-1.6)*.72),2.);
   outgoingLight*=.63+.32*smoothstep(.1,2.2,wp.y)+.41*highLight+rimLight*vec3(.93,.51,.23);
   #include <opaque_fragment>`)
 }
}
export function bloom(group,key,genre){
 const lamps={
  japan:[[-1.88,1.63],[1.88,1.32]],brazil:[[-1.39,2.18],[1.39,1.82]],
  egypt:[[0,2.48]],mexico:[[-1.24,2.05],[1.24,2.05]],
  india:[[-1.12,1.9],[1.12,2.14],[-1.54,1.36],[1.54,1.6]],
  morocco:[[-1.12,1.9],[1.12,2.14],[-1.54,1.36],[1.54,1.6]]
 }[key]
 if(!lamps)return
 const c=document.createElement('canvas');c.width=c.height=128
 const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
 for(const [p,a] of [[0,.5],[.25,.25],[.5,.075],[1,0]])g.addColorStop(p,'rgba(255,255,255,'+a+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
 const material=new T.SpriteMaterial({map:new T.CanvasTexture(c),color:genre==='fantasy'?0xff8a59:0xffac57,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:genre==='historical'?.54:.85})
 for(const [x,y] of lamps){
  const light=new T.Sprite(material)
  light.position.set(x,y,key==="brazil"?-1.03:-1.47);light.scale.setScalar(key==='egypt'?1.36:.92)
  group.add(light)
 }
}


