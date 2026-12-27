class SampleInput extends AudioWorkletProcessor{
 constructor(){super();this.samples=new Float32Array(1024);this.n=0}
 process(inputs){
  const x=inputs[0]?.[0]
  if(x)this.samples.set(x,this.n)
  else this.samples.fill(0,this.n,this.n+128)
  this.n+=128
  if(this.n===this.samples.length){
   this.port.postMessage({start:currentFrame+128-this.n,pcm:this.samples})
   this.n=0
  }
  return true
 }
}
registerProcessor('studio-sampler',SampleInput)
