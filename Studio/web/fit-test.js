import * as T from 'three'
import {sampleFit,profile} from './calibration.js'
// Accelerated virtual samples for the hidden Electron --test window only.
export function testFit(){
 let t=performance.now()+3000
 const $=id=>document.getElementById(id)
 for(let step=0;step<11;step++){
  const title=$('fitTitle').textContent
  for(let i=0;i<220&&title===$('fitTitle').textContent;i++){
   const a=Math.sin(i*.095),x=step===4?a*.08:0
   const q=new T.Quaternion().setFromEuler(new T.Euler(step===1?a*.19:0,step===2?a*.58:0,step===3?a*.29:0,'YXZ'))
   const eye=step===6?.07:step===7?.65:step===8?.92:0
   const c={eyeLookOutLeft:step===5?a*.4:0,eyeLookUpLeft:step===5?a*.41:0,eyeBlinkLeft:eye,eyeBlinkRight:eye,jawOpen:step>=9?.29:0,mouthSmileLeft:step===10?.72:0,mouthSmileRight:step===10?.68:0}
   t+=40
   sampleFit(t,{time:t,q,c,rest:{},slide:x},{mic:true,rms:step>=9?.08:.002,laugh:step===10?.51:0})
  }
  if(title===$('fitTitle').textContent){$('fitCancel').click();return 'failed '+title}
 }
 $('fitSave').click()
 return JSON.stringify(profile)
}
