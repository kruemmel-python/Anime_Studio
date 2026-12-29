import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdtemp,readFile,writeFile,rm,readdir} from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {markChoruses,eventAt,feeling,makeTracks,scoreAt,validateTracks,tracks} from './web/film-score.mjs'
import {planStory} from './web/director-plan.mjs'
test('Text, Negation und lokale Audiowertung',()=>{
 for(const [text,mood] of Object.entries({'Ich vermisse dich':'longing','Wir lachen':'joy','Nicht glücklich':'sad','voller Wut':'angry','hoffnungslos':'despair','traurig':'sad'}))assert.equal(feeling(text),mood)
 assert.equal(feeling('',[0,.01,0,0,.8]),'angry')
})
test('Wiederkehrende Zeilen markieren beide Refrains',()=>{
 const line={text:'Die Sonne scheint',level:.62}
 const result=markChoruses([{...line,time:0},{...line,time:6,text:'Pause'},{...line,time:24}])
 assert.deepEqual(result.map(p=>p.chorus),[true,false,true])
})
test('11 Spuren, Handlung, Kamerafahrt und Übergänge',()=>{
 const defs=tracks({japan:['Japan']})
 const tr=makeTracks([{time:0,text:'',emotion:'sad',voice:0,level:.1},{time:12,text:'Abschied',emotion:'despair',level:.89,voice:.8}],60,defs,planStory,true)
 assert.equal(Object.keys(tr).length,11)
 assert.equal(tr.camera[0].value,'orbit')
 assert(tr.story.some(e=>e.value==='departure'))
 assert.deepEqual(validateTracks(tr,defs),tr)
 assert.throws(()=>validateTracks({room:[{time:0,value:'bad',power:1,fade:0}]},defs))
 assert(!scoreAt({tracks:tr,mute:{face:true}},13).face)
 const seq=[0,1,2].map((time,i)=>({time,value:'level',power:i===1?1:0,fade:2}))
 assert.equal(eventAt(seq,1.5).power,.5)
 assert(Math.abs(eventAt(seq,1.999).power-1)<.001)
})
test('Schreibreihenfolge, Abbruch und Ersetzen der WebM-Datei',async()=>{
 const folder=await mkdtemp(path.join(os.tmpdir(),'kryth-film-check-'))
 const filePath=path.join(folder,'x.webm')
 try{
  let call
  const sender={once(){},isDestroyed(){return false}}
  createRequire(import.meta.url)('./film-save.cjs')({win:{webContents:sender},ipcMain:{handle:(_,fn)=>call=(...args)=>fn({sender},...args)},dialog:{showSaveDialog:async()=>({filePath})}})
  await writeFile(filePath,'old')
  await call('start')
  await call('write',Buffer.from('abc'),0)
  await call('cancel')
  assert.equal(await readFile(filePath,'utf8'),'old')
  await call('start')
  await call('write',Buffer.from('abc'),0)
  await call('write',Buffer.from('X'),1)
  await call('finish')
  assert.equal(await readFile(filePath,'utf8'),'aXc')
  assert.deepEqual(await readdir(folder),['x.webm'])
 }finally{await rm(folder,{recursive:true,force:true})}
})
