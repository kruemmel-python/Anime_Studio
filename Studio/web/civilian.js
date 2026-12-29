import * as T from 'three'

// The source references missing TGA maps. Generate local material maps in
// face coordinates so brows follow the mesh and the iris follows gaze.
export function civilianFeatures(model){
 for(const eye of [true,false]){
  const size=256,pixels=new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++){
   const u=(i%size+.5)/size,v=(Math.floor(i/size)+.5)/size
   const x=eye?u*64-32:u*96-31.6,z=eye?v*64-32:v*160-110
   let color=[255,255,255]
   if(eye){
    const r=Math.hypot(x,z),a=Math.atan2(z,x)
    if(r<6.3){
     const fibre=1+.13*Math.cos(a*47)+.14*Math.sin(a*83+r*.6)
     color=r<2.8?[4,6,9]:r>5.6?[14,26,34]:[32,104,114].map(n=>n*fibre*(1-z/14))
     if(Math.hypot(x+1.6,z-2.7)<1.15)color=[255,255,255]
    }
   }else{
    const arch=20+3*Math.cos((x-3)/10)-x*.05
    const width=2.3*Math.max(0,1-((x+1)/22)**4)*(1-x/39)
    const alpha=Math.max(0,Math.min(1,(width-Math.abs(z-arch))*.95))
    color=[56,34,32].map(n=>255+(n-255)*alpha)
    const r=u*96/25
    const centre=-70.2-1.6*r*r
    const lipHeight=(z>centre?6+2*Math.exp(-((r-.29)**2)/.027):7.8)*Math.max(0,1-r*r)**.74
    const tint=Math.min(1,Math.max(0,(lipHeight-Math.abs(z-centre)+.4)/1.8))
    if(tint>0)color=(z>centre?[170,51,78]:[205,79,103]).map(n=>255+(n-255)*tint)
   }
   pixels.set([...color,255],4*i)
  }
  const map=new T.DataTexture(pixels,size,size)
  map.colorSpace=T.SRGBColorSpace;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true;map.flipY=true;map.needsUpdate=true
  model.traverse(o=>{if(o.material?.name===(eye?'Eyes':'Skin')){o.material.map=map;o.material.needsUpdate=true}})
 }
}
