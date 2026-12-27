let hands,detector,canvas,ctx
self.onmessage=async({data})=>{
 try{
  if(data.init){
   hands=data.hands
   const {PoseLandmarker,HandLandmarker,FilesetResolver}=await import(data.lib)
   const files=await FilesetResolver.forVisionTasks(data.wasm)
   const binary=await fetch(files.wasmBinaryPath).then(r=>r.arrayBuffer())
   const url=URL.createObjectURL(new Blob([binary],{type:'application/wasm'}))
   files.wasmBinaryPath=url
   try{
    detector=await (hands?HandLandmarker:PoseLandmarker).createFromOptions(files,{
     baseOptions:{modelAssetBuffer:new Uint8Array(data.model),delegate:'CPU'},
     runningMode:'VIDEO',...(hands?{numHands:2,minHandDetectionConfidence:.42,minHandPresenceConfidence:.42,minTrackingConfidence:.45}:{numPoses:1,minPoseDetectionConfidence:.45,
     minPosePresenceConfidence:.45,minTrackingConfidence:.5,outputSegmentationMasks:false})
    })
   }finally{URL.revokeObjectURL(url)}
   canvas=new OffscreenCanvas(1,1);ctx=canvas.getContext('2d',{alpha:false})
   postMessage({ready:true});return
  }
  const {frame,time,epoch}=data
  const w=Math.min(hands?640:512,frame.displayWidth),h=Math.round(w*frame.displayHeight/frame.displayWidth)
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  ctx.drawImage(frame,0,0,w,h)
  const pose=detector.detectForVideo(canvas,time)
  if(hands)postMessage({time,epoch,image:pose.landmarks,world:pose.worldLandmarks})
  else postMessage({time,epoch,aspect:w/h,image:pose.landmarks[0],world:pose.worldLandmarks[0]})
 }catch(e){postMessage({error:e.message})}
 finally{data.frame?.close()}
}
