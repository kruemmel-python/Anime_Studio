import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import * as T from 'three'
import {measure,relative,rigUpperBody} from './web/upper-body.js'
const p=[]
for(const [i,x,y,z] of [[11,.7,.32,0],[12,.3,.32,0],[13,.88,.48,0],[14,.25,.58,0],[15,.86,.27,-.1],[16,.3,.81,-.1]]){
 p[i]={x,y,z,visibility:1}
}
const rest=measure(p,p,false)
p[11].y=.22;p[11].z=.1
const pose=measure(p,p,false),mirror=measure(p,p,true)
assert.ok(relative(pose,rest).z>0 && mirror.roll<0 && mirror.yaw<0)
p[13].visibility=0
assert.deepEqual(measure(p,p,false).arms[0],[null,null])
p[11].visibility=0;assert.equal(measure(p,p,false),null)
for(const name of ['Varek','Veyra','Phoenix']){
 const file=readFileSync(new URL('./web/'+name+'.glb',import.meta.url))
 const {nodes,scenes}=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)))
 const build=i=>{
  const n=nodes[i],o=new T.Bone()
  o.name=T.PropertyBinding.sanitizeNodeName(n.name||'')
  if(n.translation)o.position.fromArray(n.translation)
  if(n.rotation)o.quaternion.fromArray(n.rotation)
  if(n.scale)o.scale.fromArray(n.scale)
  for(const c of n.children||[])o.add(build(c))
  return o
 }
 const root=new T.Group()
 root.add(...scenes[0].nodes.map(build))
 const rig=rigUpperBody(root),bone=n=>root.getObjectByName(n)
 const rot=n=>bone(n).getWorldQuaternion(new T.Quaternion())
 const pos=n=>bone(n).getWorldPosition(new T.Vector3())
 const face=rot('head'),torso=rot('spine')
 for(let i=0;i<60;i++){
  rig.restore()
  rig.apply({angles:relative(pose,rest),arms:pose.arms},1/30,true)
 }
 assert.ok(face.angleTo(rot('head'))<.0001 && torso.angleTo(rot('spine'))>.05)
 for(const [i,c] of ['L','R'].entries()){
  const a=pos('upper_arm'+c),b=pos('forearm'+c),w=pos('wrist'+c)
  assert.ok(b.clone().sub(a).angleTo(pose.arms[i][0])<.001,name+c)
  assert.ok(w.sub(b).angleTo(pose.arms[i][1])<.001,name+c)
 }
 for(let i=0;i<60;i++){rig.restore();rig.apply(null,1/30,true)}
 assert.ok(torso.angleTo(rot('spine'))<.0002)

 for(const [side,c] of ['L','R'].entries()){
  rig.clear()
  const sign=side?-1:1
  const hand=[new T.Vector3()]
  for(let d=0;d<5;d++)for(let j=0;j<4;j++)hand.push(new T.Vector3(sign*(d-2)*.02,.08+.025*j,0))
  const t={hand,contact:1,touch:hand[9],offset:new T.Vector3(),pole:new T.Vector3(.13*sign,-.24,.14)}
  const targets=[null,null];targets[side]=t
  const run=(n=45)=>{for(let i=0;i<n;i++){
   rig.restore();rig.apply({angles:new T.Vector3(),targets},1/30,true)
  }}
  run()
  const anchor=pos('head').add(name==='Phoenix'?new T.Vector3(0,-.013,.111):new T.Vector3(0,.035,.126))
  const error=pos('wrist'+c).add(t.touch).distanceTo(anchor)
  console.log(name,c,'IK mm',error*1000)
  assert.ok(error<.002)
  t.joint=9;run()
  const touchError=pos('middle01'+c).distanceTo(anchor)
  console.log('knuckle mm',touchError*1000)
  assert.ok(touchError<.005)
  const palm=rot('wrist'+c)
  for(const v of hand)v.x*=-1
  run()
  assert.ok(rot('wrist'+c).angleTo(palm)>2.8)
  const digit=bone('index02'+c),before=digit.quaternion.clone()
  hand[7].set(hand[6].x,hand[6].y,.025);run()
  assert.ok(digit.quaternion.angleTo(before)>.9)
  const last=pos('wrist'+c)
  targets[side]=null;run(4)
  assert.ok(pos('wrist'+c).distanceTo(last)<.005)
  run(60);rig.clear()
 }
}
import {targets as handTargets} from './web/hand-ik.js'
const frame={time:1,aspect:1,image:p,world:p}
const landmarks=(x,y)=>Array.from({length:21},(_,i)=>({x,y:y-i*.005,z:0}))
const image=[landmarks(.3,.81),landmarks(.86,.27)]
const hands={image,world:image}
const left=handTargets(frame,hands,{x:.86,y:.225},false,[])
assert.equal(left[0].joint,9)
assert.equal(left[0].contact,1)
assert.equal(left[1].contact,0)
const right=handTargets(frame,hands,{x:.86,y:.225},true,[])
assert.equal(right[1].joint,9)
assert.equal(right[1].offset.x,-left[0].offset.x)
console.log('PASS')
