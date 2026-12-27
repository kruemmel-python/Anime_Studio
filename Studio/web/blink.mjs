// Compare the lids before mirroring. Two distinct samples distinguish a wink
// from the first frame of an ordinary blink.
export function makeBlink(){
 let candidate=0,active=0,paired=false,last=-Infinity,result=[0,0]
 return function blink(now,left,right,fit={}){
  if(now===last)return result
  if(now-last>160){active=candidate=0;paired=false}
  last=now
  const high=Math.max(left,right),low=Math.min(left,right)
  const side=left>right?1:-1
  const threshold=fit[side===1?'Left':'Right']??.34
  const gap=high-low
  const strong=high>=threshold&&gap>=threshold*.65&&low<=high*.55
  if(high<.13)paired=false
  if(low>.32&&low>=high*.5)paired=true
  if(active&&(side!==active||high<threshold*.55||gap<threshold*.35||low>=high*.65))active=0
  if(strong&&candidate===side){active=side;paired=false}
  candidate=strong?side:0
  if(active)return result=active===1?[1,0]:[0,1]
  const both=paired?Math.min(1,high*1.25):low
  return result=[both,both]
 }
}

