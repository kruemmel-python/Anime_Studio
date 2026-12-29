import {beatGrid,beatAt} from './rhythm.mjs'
const rate=44100,hop=1024,block=224*hop,span=255*hop
export let currentDigest=''
let grid=null
export function musicBeat(seconds){return grid?beatAt(grid,seconds):null}
function setGrid(value){
 grid=value
 el('tempo').textContent=grid?Math.round(6000/grid.period)+' BPM':''
}
let generation=0,request=0,pending,results=[],loaded,metadata=false,complete=false
let checkpoint=null
const el=id=>document.getElementById(id)
function update(){
 el('play').disabled=!(metadata&&complete)
}
export function receiveScan(msg){
 if(msg.error&&pending)receiveScan({scan:pending.id,failed:msg.error})
 if(msg.scan===undefined)return false
 if(msg.scan===pending?.id){
  const job=pending
  pending=null
  clearTimeout(job.timer)
  if(msg.failed)job.reject(Error(msg.failed))
  else job.resolve(msg)
 }
 return true
}
function analyze(pcm,force){
 return new Promise((resolve,reject)=>{
  const id=++request
  const timer=setTimeout(()=>receiveScan({scan:id,failed:'Zeitüberschreitung'}),90000)
  pending={id,resolve,reject,timer}
  try{studio.audio({scan:id,force,pcm:pcm.buffer})}
  catch(e){receiveScan({scan:id,failed:e.message})}
 })
}
export function metadataReady(){metadata=true;update()}
export function cancelScan(){
 generation++
 if(pending)receiveScan({scan:pending.id,failed:'Abgebrochen'})
}
function description(music,blocks){
 return music?'Musik · nur Stimme':blocks.some(Boolean)?'Stimmfilter aktiv':'Sprache erkannt'
}
export async function scanWav(blob,refresh=false){
 cancelScan()
 currentDigest=''
 if(blob){loaded=blob;metadata=false}
 if(!loaded)return
 const token=generation,mode=el('wavMode').value
 const label=el('vocalStatus')
 delete label.dataset.failed
 label.removeAttribute('title')
 let phase='Datei lesen'
 results=[];complete=false;update();setGrid(null)
 if(mode==='speech'){
  label.textContent='Sprache · Originalpegel'
  complete=true;update();return
 }
 label.textContent='Prüfe gespeicherte Analyse …'
 try{
  const bytes=await loaded.arrayBuffer()
  if(token!==generation)return
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  const key=mode+'-'+Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('')
  if(token!==generation)return
  currentDigest=key.split('-')[1]
  if(!refresh&&studio.wavCache){
   let cached=await studio.wavCache(key).catch(()=>null)
   // Both modes separate every block once music has been confirmed.
   if(!cached&&token===generation){
    const alternate=await studio.wavCache((mode==='auto'?'vocals-':'auto-')+currentDigest).catch(()=>null)
    if(alternate?.music&&alternate.blocks.every(Boolean)&&token===generation){
     cached=alternate
     // Project saves look up the analysis under the selected mode.
     await studio.wavCache(key,cached).catch(()=>false)
    }
   }
   if(token!==generation)return
   if(cached){
    if(cached.rhythm===undefined){
     label.textContent='Ermittle Takt …'
     try{
      const audio=await new OfflineAudioContext(2,1,rate).decodeAudioData(bytes)
      if(token!==generation)return
      cached.rhythm=beatGrid(audio)
      await studio.wavCache(key,cached).catch(()=>false)
     }catch(e){console.warn(e)}
     if(token!==generation)return
    }
    checkpoint=null
    setGrid(cached.rhythm)
    results=cached.blocks
    complete=true;update()
    label.textContent=description(cached.music,results)+' · aus Speicher'
    return
   }
  }
  phase='Audio dekodieren'
  label.textContent='Audio wird dekodiert …'
  const decoder=new OfflineAudioContext(2,1,rate)
  const audio=await decoder.decodeAudioData(bytes)
  if(token!==generation)return
  phase='Takt bestimmen'
  setGrid(beatGrid(audio))
  phase='Stimmfilter starten'
  const left=audio.getChannelData(0),right=audio.numberOfChannels>1?audio.getChannelData(1):left
  const status=await studio.status()
  if(token!==generation)return
  if(status.error)throw Error(status.error)
  const count=Math.ceil(audio.length/block)
  if(refresh||checkpoint?.key!==key)checkpoint={key,blocks:[],music:false}
  const blocks=checkpoint.blocks
  let music=checkpoint.music,engine=''
  async function separate(offset,force){
   const pcm=new Int16Array(2*span)
   for(const [channel,signal] of [left,right].entries()){
    const start=offset-16*hop
    for(let i=Math.max(0,-start);i<Math.min(span,audio.length-start);i++){
     pcm[channel*span+i]=Math.min(32767,Math.max(-32768,signal[start+i]*32768))
    }
   }
   phase=(force?'Stimme isolieren ':'Analyse ')+(offset/block+1)+'/'+count
   for(let attempt=0;;attempt++){
    if(token!==generation)throw Error('Abgebrochen')
    label.textContent=phase+' · '+Math.floor(100*offset/audio.length)+' %'+engine+(attempt?' · neuer Versuch '+attempt:'')
    try{
     const part=await analyze(pcm,force)
     if(!(part.frames?.length===224||(!force&&!part.music&&part.frames===null)))throw Error('Unvollständige Stimmspur')
     return part
    }catch(e){
     if(token!==generation||attempt>=3||!e.message.includes('ausgelastet'))throw e
     await new Promise(resolve=>setTimeout(resolve,400*(2**attempt)))
    }
   }
  }
  for(let offset=blocks.length*block;offset<audio.length;offset+=block){
   const part=await separate(offset,mode==='vocals'||music)
   if(token!==generation)return
   music ||= part.music
   checkpoint.music=music
   if(part.engine)engine=' · '+part.engine
   blocks.push(part.frames)
  }
  // Music may first appear after a spoken intro. Never mix raw and
  // separated frames in a song, even when seeking back to its beginning.
  if(music)for(let i=0;i<blocks.length;i++){
   if(blocks[i]!==null)continue
   const part=await separate(i*block,true)
   if(token!==generation)return
   if(!part.frames)throw Error('Stimmspur fehlt')
   blocks[i]=part.frames
  }
  const saved=studio.wavCache&&await studio.wavCache(key,{music,blocks,samples:audio.length,rhythm:grid}).catch(()=>false)
  if(token!==generation)return
  results=blocks
  checkpoint=null
  complete=true;update()
  label.textContent=description(music,blocks)+(saved?' · gespeichert':' · nicht gespeichert')
 }catch(e){
  if(token!==generation)return
  console.error(e)
  label.dataset.failed='true'
  const reason=e.name==='EncodingError'?'Audioformat nicht lesbar':e.message||'Unbekannter Fehler'
  label.textContent=phase+' · '+reason.slice(0,125)
  label.title=reason
 }
}
export function vocalFrame(seconds){
 const index=Math.max(0,Math.round(seconds*rate/hop))
 const at=i=>results[Math.floor(i/224)]?.[i%224]
 const frame=at(Math.min(index,results.length*224-1))
 if(!frame)return null
 // Centre the vowel estimate on playback time, keeping transients and level intact.
 const bands=frame.slice(3)
 if(bands.length&&frame[2]>0){
  for(const neighbor of [at(index-1),at(index+1)]){
   if(!neighbor?.[2])continue
   const weight=.21*Math.min(1,neighbor[2]/frame[2])
   for(let k=0;k<bands.length;k++)bands[k]+=weight*(neighbor[k+3]-frame[k+3])
  }
 }
 return {rms:frame[0],energy:frame[2]||0,bands}
}
