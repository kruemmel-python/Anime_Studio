import {Muxer,StreamTarget} from '../node_modules/webm-muxer/build/webm-muxer.mjs'
import {decode} from './film-analysis.js'
export function dimensions(format,short){
 const even=v=>2*Math.round(v/2)
 const long=even(short*16/9)
 return format==='9:16'?[short,long]:format==='21:9'?[long,even(long*9/21)]:[long,short]
}
export async function exportVideo({canvas,blob,format,size,render,signal,progress,volume=()=>1,fps=24}){
 const [width,height]=dimensions(format,size)
 const sampleRate=48000,channels=2
 const source=await decode(blob,sampleRate)
 const stereo=[source.getChannelData(0),source.getChannelData(Math.min(1,source.numberOfChannels-1))]
 let queue=[],pending=0
 const target=new StreamTarget({chunked:true,chunkSize:1024*1024,onData:(data,pos)=>{
  pending+=data.length
  queue.push([data.slice(),pos])
 }})
 async function flush(){
  while(queue.length){
   signal.throwIfAborted()
   const [data,pos]=queue.shift()
   await studio.filmFile('write',data,pos);pending-=data.length
  }
 }
 const bitrate=Math.round(width*height*fps*.155)
 const config={codec:'vp8',width,height,bitrate,framerate:fps,latencyMode:'realtime',hardwareAcceleration:'prefer-software'}
 if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('Auflösung auf diesem Gerät nicht verfügbar.')
 const mux=new Muxer({target,firstTimestampBehavior:'offset',video:{codec:'V_VP8',width,height,frameRate:fps},audio:{codec:'A_OPUS',sampleRate,numberOfChannels:channels}})
 let failure=null
 const error=e=>{failure=e}
 const video=new VideoEncoder({output:(c,m)=>mux.addVideoChunk(c,m),error})
 const audio=new AudioEncoder({output:(c,m)=>mux.addAudioChunk(c,m),error})
 let started=false
 try{
  started=await studio.filmFile('start')
  if(!started)return false
  video.configure(config);audio.configure({codec:'opus',sampleRate,numberOfChannels:channels,bitrate:192000})
  let start=0,last=volume(0)
  const count=Math.ceil(source.duration*fps)
  for(let i=0;i<count;i++){
   signal.throwIfAborted()
   await render(i/fps,width,height,1/fps)
   if(canvas.width!==width||canvas.height!==height)throw Error('Bildgröße hat sich geändert.')
   const frame=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)})
   try{video.encode(frame,{keyFrame:i%(fps*2)===0})}finally{frame.close()}
   const end=Math.min(source.length,Math.round((i+1)*sampleRate/fps))
   while(start<end){
    const len=Math.min(960,end-start),data=new Float32Array(len*2)
    const gain=volume((start+len)/sampleRate)
    for(let j=0;j<len;j++){
     const g=last+(gain-last)*(j+1)/len
     data[j]=stereo[0][start+j]*g;data[len+j]=stereo[1][start+j]*g
    }
    const pcm=new AudioData({format:'f32-planar',sampleRate,numberOfFrames:len,numberOfChannels:2,timestamp:Math.round(1e6*start/sampleRate),data})
    try{audio.encode(pcm)}finally{pcm.close()}
    start+=len;last=gain
   }
   if(i%8===0||video.encodeQueueSize>8){
    progress(100*i/count)
    while(video.encodeQueueSize>6&&!failure){signal.throwIfAborted();await new Promise(r=>setTimeout(r,5))}
    await new Promise(r=>setTimeout(r,0))
   }
   if(pending>=2097152)await flush()
   if(failure)throw failure
  }
  await Promise.all([audio.flush(),video.flush()])
  if(failure)throw failure
  signal.throwIfAborted()
  mux.finalize();progress(100)
  await flush();signal.throwIfAborted()
  return await studio.filmFile("finish")
 }finally{
  if(video.state!=='closed')video.close()
  if(audio.state!=='closed')audio.close()
  if(started)await studio.filmFile("cancel").catch(()=>{})
 }
}
