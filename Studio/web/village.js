import * as T from 'three'
import {arena} from './onyx-arena.js'
export const songName=name=>/^walküren schlafen nur\.wav$/iu.test(name?.normalize('NFC'))
export const poleZ=.315
function stand(){
 const g=new T.Group()
 const steel=new T.MeshStandardMaterial({color:0x242337,metalness:.7,roughness:.32})
 const brass=new T.MeshStandardMaterial({color:0xd49754,metalness:.78,roughness:.31})
 const dark=new T.MeshStandardMaterial({color:0x100f16,roughness:.85})
 function add(parent,geo,m,y){
  const o=new T.Mesh(geo,m);o.position.y=y;parent.add(o);return o
 }
 const rod=(r,h,y,m=steel)=>add(g,new T.CylinderGeometry(r,r,h,32),m,y)
 rod(.178,.019,.01);rod(.167,.005,.021,brass);rod(.15,.009,.027)
 rod(.046,.065,.054);rod(.04,.009,.09,brass)
 rod(.015,.92,.54);rod(.011, .57,1.235)
 rod(.022,.075,.968);rod(.023,.007,1,brass)
 rod(.018,.285,1.284,dark)
 for(const y of [1.14,1.28,1.43,1.49])rod(.019,.007,y,brass)
 const mic=new T.Group();g.add(mic);mic.position.y=1.505;mic.rotation.x=-1.24
 mic.scale.setScalar(.7)
 add(mic,new T.CylinderGeometry(.026,.017,.19,32),steel,.018)
 for(const y of [-.07,.091,.11])add(mic,new T.CylinderGeometry(.027,.027,.005,32),brass,y)
 add(mic,new T.SphereGeometry(.041,32,24),dark,.147)
 add(mic,new T.SphereGeometry(.042,42,30),new T.MeshStandardMaterial({color:0x9898ae,wireframe:true}),.147)
 add(mic,new T.CylinderGeometry(.043,.043,.004,40),brass,.147)
 g.position.z=poleZ
 return g
}
export async function village(loader){
 const {scene}=await loader.loadAsync('./studios/walkueren.glb')
 const g=arena(true)
 g.name='Walkürenfels'
 const groups=new Map()
 let ledge
 scene.updateMatrixWorld(true)
 scene.traverse(m=>{
  if(!m.isMesh)return
  if(m.material.name.includes('Forest_Ledge_Rock_Medium'))ledge=m
  if(!groups.has(m.geometry))groups.set(m.geometry,[])
  groups.get(m.geometry).push(m)
 })
 const town=new T.Group()
 for(const list of groups.values()){
  const m=list[0],mat=m.material
  const keep=list.filter(v=>{
   const [x,y,z]=new T.Vector3().setFromMatrixPosition(v.matrixWorld).toArray()
   if(/Pruned_Tree/.test(mat.name)&&Math.abs(z+67)<10)return false
   if(/Ledge|Cliff|Forest_Rock|Tree|Boulder/.test(mat.name)&&x<14&&Math.abs(z+67)<19)return false
   return true
  })
  const batch=new T.InstancedMesh(m.geometry,mat,keep.length)
  mat.color.multiply(new T.Color(.59,.55,.72))
  if(/Coastal_Cliff/.test(mat.name))mat.color.multiplyScalar(.48)
  keep.forEach((v,i)=>{
   const matrix=v.matrixWorld.clone()
   if(/Coastal_Cliff/.test(mat.name))matrix.scale(new T.Vector3(1,.49,1))
   batch.setMatrixAt(i,matrix)
  })
  town.add(batch)
 }
 town.rotation.y=Math.PI/2
 town.scale.setScalar(.54)
 town.position.set(67*.54,-3.32,4)
 g.add(town)
 // Flatten only the crown of the original Nordic rock for the singer's feet.
 const rock=ledge.geometry.clone()
 rock.computeBoundingBox()
 const size=rock.boundingBox.getSize(new T.Vector3())
 rock.center();rock.scale(4.5/size.x,2.4/size.y,3.8/size.z)
 const p=rock.attributes.position
 for(let i=0;i<p.count;i++){
  const d=Math.hypot(p.getX(i),p.getZ(i))
  p.setY(i,Math.min(0,p.getY(i)-.29-.22*Math.max(0,d-.7)))
 }
 rock.computeVertexNormals()
 g.add(new T.Mesh(rock,ledge.material))
 const shadow=new T.Mesh(new T.PlaneGeometry(1.7,.98),new T.ShaderMaterial({
  transparent:true,depthWrite:false,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 v;void main(){gl_FragColor=vec4(.01,.008,.02,.78*pow(max(0.,1.-length(v-.5)*2.),2.));}'
 }))
 shadow.rotation.x=-Math.PI/2;shadow.position.y=.003;g.add(shadow)
 const warm=new T.PointLight(0xffc087,2.1,3)
 warm.position.set(-.75,1.9,1.1);g.add(warm)
 g.stand=stand();g.add(g.stand)
 return g
}
