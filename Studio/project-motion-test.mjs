import test from 'node:test'
import assert from 'node:assert/strict'
import {File} from 'node:buffer'
import catalog from './web/motions/catalog.js'
import {clipKeys,motionFile,readMotion,motionData,installMotions} from './web/project-motion.js'

test('all catalog motions survive numeric sample validation, aliases share one source',async()=>{
 const clips=new Map()
 assert.deepEqual([...clipKeys([{id:'clip16'},{id:'clip13'}])],['clip13'])
 for(const id of clipKeys(catalog))await readMotion(await motionFile(id),clips)
 assert.equal(clips.size,16)
 const prev=installMotions(clips)
 try{
  for(const [id,{data,file}] of clips){
   assert.equal(await motionData(id),data)
   assert.equal(await motionFile(id),file)
  }
 }finally{installMotions(prev)}
})
test('untrusted clip fields, malformed rotations and imported script names are refused',async()=>{
 const file=await motionFile('clip15')
 const data=JSON.parse(await file.text())
 const accept=(name=file.name)=>readMotion(new File([JSON.stringify(data)],name),new Map())
 await assert.rejects(accept('../clip15.js'))
 data.frames[0].pose.Hips=[0,0,0,0]
 await assert.rejects(accept())
 data.frames[0].pose.Hips=[0,0,0,1]
 data.frames[0].pose.constructor=[0,0,0,1]
 await assert.rejects(accept())
})

