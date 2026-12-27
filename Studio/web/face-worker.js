// Keep inference off the render thread. Only one frame can be in flight.
let model,canvas,ctx,eyePoints
self.onmessage=async({data})=>{
 try{
  if(data.init){
   eyePoints=(await import('./eyelids.js')).eyePoints
   const {FaceLandmarker,FilesetResolver}=await import(data.lib)
   const files=await FilesetResolver.forVisionTasks(data.wasm)
   const bytes=await fetch(files.wasmBinaryPath).then(r=>r.arrayBuffer())
   files.wasmBinaryPath=URL.createObjectURL(new Blob([bytes],{type:'application/wasm'}))
   try{model=await FaceLandmarker.createFromOptions(files,{...data.options,baseOptions:{modelAssetBuffer:new Uint8Array(data.model),delegate:'CPU'}})}
   finally{URL.revokeObjectURL(files.wasmBinaryPath)}
   canvas=new OffscreenCanvas(640,480);ctx=canvas.getContext('2d',{alpha:false})
   postMessage({ready:true});return
  }
  const {frame,time,token}=data
  if(canvas.width!==frame.displayWidth||canvas.height!==frame.displayHeight){
   canvas.width=frame.displayWidth;canvas.height=frame.displayHeight
  }
  ctx.drawImage(frame,0,0)
  const r=model.detectForVideo(canvas,time)
  postMessage({time,token,chin:r.faceLandmarks?.[0]?.[152],eyes:eyePoints(r.faceLandmarks?.[0]),aspect:canvas.width/canvas.height,matrix:r.facialTransformationMatrixes?.[0]?.data,scores:r.faceBlendshapes?.[0]?.categories})
 }catch(e){postMessage({error:e.message})}
 finally{data.frame?.close()}
}
