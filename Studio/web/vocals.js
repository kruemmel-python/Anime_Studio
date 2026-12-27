import {beatGrid,beatAt} from './rhythm.mjs'
const rate=44100,hop=1024,block=224*hop,span=255*hop
let grid=null
export function musicBeat(seconds){return grid?beatAt(grid,seconds):null}
function setGrid(value){
 grid=value
 el('tempo').textContent=grid?Math.round(6000/grid.period)+' BPM':''
}
let generation=0,request=0,pending,results=[],loaded,metadata=false,complete=false
const el=id=>document.getElementById(id)
function update(){
 el('play').disabled=!(metadata&&complete)
}
export function receiveScan(msg){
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
  studio.audio({scan:id,force,pcm:pcm.buffer})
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
 if(blob){loaded=blob;metadata=false}
 if(!loaded)return
 const token=generation,mode=el('wavMode').value
 const label=el('vocalStatus')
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
  if(!refresh&&studio.wavCache){
   const cached=await studio.wavCache(key).catch(()=>null)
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
    setGrid(cached.rhythm)
    results=cached.blocks
    complete=true;update()
    label.textContent=description(cached.music,results)+' · aus Speicher'
    return
   }
  }
  label.textContent='WAV wird dekodiert …'
  const decoder=new OfflineAudioContext(2,1,rate)
  const audio=await decoder.decodeAudioData(bytes)
  if(token!==generation)return
  setGrid(beatGrid(audio))
  const left=audio.getChannelData(0),right=audio.numberOfChannels>1?audio.getChannelData(1):left
  const status=await studio.status()
  if(token!==generation)return
  if(status.error)throw Error(status.error)
  let music=false,engine=''
  const blocks=[],count=Math.ceil(audio.length/block)
  for(let offset=0;offset<audio.length;offset+=block){
   const pcm=new Int16Array(2*span)
   for(const [channel,signal] of [left,right].entries()){
    const start=offset-16*hop
    for(let i=Math.max(0,-start);i<Math.min(span,audio.length-start);i++){
     pcm[channel*span+i]=Math.min(32767,Math.max(-32768,signal[start+i]*32768))
    }
   }
   label.textContent='Analyse '+(blocks.length+1)+'/'+count+' · '+Math.floor(100*offset/audio.length)+' %'+engine
   const part=await analyze(pcm,mode==='vocals'||music)
   if(token!==generation)return
   music ||= part.music
   if(part.engine)engine=' · '+part.engine
   blocks.push(part.frames)
  }
  const saved=studio.wavCache&&await studio.wavCache(key,{music,blocks,samples:audio.length,rhythm:grid}).catch(()=>false)
  if(token!==generation)return
  results=blocks
  complete=true;update()
  label.textContent=description(music,blocks)+(saved?' · gespeichert':' · nicht gespeichert')
 }catch(e){
  if(token!==generation)return
  console.error(e)
  label.textContent=e.name==='EncodingError'?'WAV nicht lesbar. Bitte PCM-WAV wählen.':'Analyse fehlgeschlagen. Bitte erneut starten.'
 }
}
export function vocalFrame(seconds){
 const index=Math.max(0,Math.round(seconds*rate/hop))
 const section=results[Math.min(results.length-1,Math.floor(index/224))]
 if(!section)return null
 const [rms,shape]=section[Math.min(223,index-224*Math.min(results.length-1,Math.floor(index/224)))]
 return {rms,shape}
}
