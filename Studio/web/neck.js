import * as T from 'three'

// Varek's exported neck ends at 1.830 m and is rigidly attached to the spine.
// Extend the last ring inside the skull and weight the two light strips with it.
export function bindNeck(root){
 const head=root.getObjectByName('head'), spine=head.parent
 root.traverse(mesh=>{
  if(!mesh.isSkinnedMesh||mesh.morphTargetDictionary?.nasalFlare!==undefined)return
  const skin=mesh.material.name==='Basalt'
  if(!skin&&mesh.material.name!=='Nal')return
  const {position:p,skinIndex:j,skinWeight:w}=mesh.geometry.attributes
  const parentIndex=mesh.skeleton.bones.indexOf(spine), headIndex=mesh.skeleton.bones.indexOf(head)
  for(let i=0;i<p.count;i++){
   const y=p.getY(i)
   if(j.getX(i)!==parentIndex||y<1.67||y>1.831)continue
   const upper=skin&&y>1.82
   if(upper)p.setXYZ(i,p.getX(i)*.88,1.854,p.getZ(i)*.89+.009)
   if(!skin&&y>1.79)p.setXYZ(i,p.getX(i)*.78,y+.013,p.getZ(i)*.8)
   const amount=upper?1:T.MathUtils.smoothstep(y,1.667,1.825)
   j.setXYZW(i,parentIndex,headIndex,0,0)
   w.setXYZW(i,1-amount,amount,0,0)
  }
 })
 // Correct the original low pivot without accumulating offsets between mixer updates.
 const origin=head.position.clone(), pivot=new T.Vector3(0,.058,-.009)
 const shifted=new T.Vector3()
 return {
  head,
  reset(){head.position.copy(origin)},
  pose(){
   origin.copy(head.position)
   shifted.copy(pivot).applyQuaternion(head.quaternion)
   head.position.add(pivot).sub(shifted)
  }
 }
}

