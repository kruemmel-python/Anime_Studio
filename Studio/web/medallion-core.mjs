// Pixel space: origin at top left. Object space: +Y up, +Z front, metres.
const tau=2*Math.PI, clip=(x,l=0,h=1)=>Math.max(l,Math.min(x,h))
function sample(a,w,h,x,y){
 x=clip(x,0,w-1);y=clip(y,0,h-1)
 const i=Math.floor(x)+w*Math.floor(y),u=x%1,v=y%1,r=x<w-1?1:0,b=y<h-1?w:0
 return (1-v)*((1-u)*a[i]+u*a[i+r])+v*((1-u)*a[i+b]+u*a[i+b+r])
}
export function analyze({width:w,height:h,data:p}){
 const size=w*h,lum=new Float32Array(size),mask=new Uint8Array(size)
 // Estimate the backdrop from the median border colour.
 const edge=[[],[],[],[]]
 function add(i){for(let j=0;j<4;j++)edge[j].push(p[4*i+j])}
 for(let x=0;x<w;x++){add(x);add(size-w+x)}
 for(let y=0;y<h;y++){add(w*y);add(w*y+w-1)}
 const bg=edge.map(a=>a.sort((x,y)=>x-y)[a.length>>1])
 const alpha=bg[3]<100
 for(let i=0;i<size;i++){
  const k=4*i
  lum[i]=(.2126*p[k]+.7152*p[k+1]+.0722*p[k+2])*p[k+3]/65025
  mask[i]=Number(p[k+3]>100&&(alpha||Math.abs(p[k]-bg[0])+Math.abs(p[k+1]-bg[1])+Math.abs(p[k+2]-bg[2])>84))
 }
 const queue=new Int32Array(size),labels=new Int32Array(size)
 let best=0,label=0,count=0,box
 for(let i=0;i<size;i++)if(mask[i]&&!labels[i]){
  let l=w,r=0,t=h,b=0,n=1
  queue[0]=i;labels[i]=++label
  function visit(j){if(mask[j]&&!labels[j]){labels[j]=label;queue[n++]=j}}
  for(let k=0;k<n;k++){
   const j=queue[k],x=j%w,y=(j-x)/w
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
   if(x)visit(j-1);if(x<w-1)visit(j+1);if(y)visit(j-w);if(y<h-1)visit(j+w)
  }
  if(n>count){count=n;best=label;box=[l,r,t,b]}
 }
 let [l,r,t,b]=box||[0,w-1,0,h-1]
 let found=count>size*.035&&r-l>12&&b-t>12&&count/((r-l+1)*(b-t+1))>.22&&(alpha||count<size*.9)
 if(!found){l=t=0;r=w-1;b=h-1}
 // Dark engravings can split a metallic rim into many disconnected components.
 // Detect tightly cropped coins independently from their surface artwork.
 let circleHits=0
 for(let i=0;i<256;i++){
  const a=i*tau/256
  for(let f=1.414;f>=.935;f-=.002){
   const u=Math.round((w-1)*(.5+.5*f*Math.cos(a))),v=Math.round((h-1)*(.5+.5*f*Math.sin(a)))
   if(u>=0&&u<w&&v>=0&&v<h&&mask[u+w*v]){
    if(f<1.018)circleHits++
    break
   }
  }
 }
 const fullRim=circleHits>234
 if(fullRim){l=t=0;r=w-1;b=h-1;found=true}
 const x=(l+r)/2,y=(t+b)/2,rx=(r-l)/2,ry=(b-t)/2,rad=new Float32Array(512)
 for(let i=0;i<rad.length;i++){
  const a=i*tau/rad.length,dx=Math.cos(a)*rx,dy=-Math.sin(a)*ry
  let d=1
  if(found&&!fullRim)for(let f=1.42;f>.12;f-=.55/Math.max(rx,ry)){
   let u=Math.round(x+dx*f),v=Math.round(y+dy*f)
   if(u>=0&&u<w&&v>=0&&v<h&&labels[u+w*v]===best){d=f;break}
  }
  rad[i]=d
 }
 const shape=rad.map((_,i)=>[-2,-1,0,1,2].map(j=>rad[(i+j+512)%512]).sort((a,b)=>a-b)[2])
 // Normalise contrast robustly so a few highlights cannot flatten the entire image.
 const hist=new Uint32Array(256);let num=0
 for(let i=0;i<size;i++)if(fullRim||!found||labels[i]===best){hist[Math.round(lum[i]*255)]++;num++}
 function quantile(p){let k=0,n=0;while(k<255&&(n+=hist[k])<num*p)k++;return k/255}
 const lo=quantile(.025),span=Math.max(.16,quantile(.975)-lo)
 for(let i=0;i<size;i++)lum[i]=clip((lum[i]-lo)/span)
 return {w,h,lum,x,y,rx,ry,shape,found}
}
function blur(a,w,h,r){
 if(!r)return a
 const b=new Float32Array(a.length),c=new Float32Array(a.length)
 for(let y=0;y<h;y++){
  let s=0
  for(let x=-r;x<w;x++){
   if(x+r<w)s+=a[y*w+x+r]
   if(x>r)s-=a[y*w+x-r-1]
   if(x>=0)b[y*w+x]=s/(Math.min(w-1,x+r)-Math.max(0,x-r)+1)
  }
 }
 for(let x=0;x<w;x++){
  let s=0
  for(let y=-r;y<h;y++){
   if(y+r<h)s+=b[(y+r)*w+x]
   if(y>r)s-=b[(y-r-1)*w+x]
   if(y>=0)c[y*w+x]=s/(Math.min(h-1,y+r)-Math.max(0,y-r)+1)
  }
 }
 return c
}
export function buildRelief(src,{rings=120,width=50,base=3,depth=1.5,invert=false,smooth=1,form='auto',dx=0,dy=0,zoom=1}={}){
 const {w,h,shape}=src
 if(!Number.isInteger(rings)||rings<8||rings>256||!(width>0&&base>0&&depth>=0&&zoom>0))throw Error('Ungültige Abmessungen')
 const auto=form==='auto',circle=form==='circle',cx=(auto?src.x:(w-1)/2)+dx*w,cy=(auto?src.y:(h-1)/2)+dy*h
 const rx=(auto?src.rx:circle?Math.min(w-1,h-1)/2:(w-1)/2)/zoom
 const ry=(auto?src.ry:circle?Math.min(w-1,h-1)/2:(h-1)/2)/zoom
 const height=blur(src.lum,w,h,Math.round(smooth*Math.max(w,h)/650))
 const pos=[],uv=[],faces=[],scale=width/2000,thick=base/1000
 function vertex(x,y,z,u=.995,v=.5){pos.push(x,y,z);uv.push(u,v);return pos.length/3-1}
 function front(q,i,n){
  const a=i*tau/n,j=i*512/n,k=Math.floor(j)
  const d=auto&&src.found?(shape[k]*(1-j%1)+shape[(k+1)%512]*(j%1))*.992:1
  const x=d*Math.cos(a)*q,y=d*Math.sin(a)*q,u=cx+x*rx,v=cy-y*ry
  const tone=sample(height,w,h,u,v)
  const z=depth*.001*(invert?1-tone:tone)*clip((1-q)*35)
  return vertex(x*scale,y*scale*ry/rx,z,.96*(clip(u,0,w-1)+.5)/w,1-(clip(v,0,h-1)+.5)/h)
 }
 // Join successive rings in angular order, sharing every edge, including the seam.
 let prev=front(0,0,1),m=1
 function join(start,n){
  let a=0,b=0
  while(a<m||b<n){
   const i=prev+a%m,j=start+b%n
   if((b+1)*m<=(a+1)*n){faces.push(i,j,start+(++b)%n)}
   else {if(m>1)faces.push(i,j,prev+(a+1)%m);a++}
  }
  prev=start;m=n
 }
 for(let l=1;l<=rings;l++){
  const n=rings*4,start=pos.length/3
  for(let i=0;i<n;i++)front(l/rings,i,n)
  join(start,n)
 }
 const edge=prev,bevel=Math.min(thick*.16,scale*.016)
 for(const [factor,z] of [[1,-bevel*.18],[1,-thick+bevel],[1-bevel/scale,-thick]]){
  const start=pos.length/3
  for(let i=0;i<m;i++)vertex(pos[3*(edge+i)]*factor,pos[3*(edge+i)+1]*factor,z)
  join(start,m)
 }
 const center=vertex(0,0,-thick)
 for(let i=0;i<m;i++)faces.push(prev+i,center,prev+(i+1)%m)
 let left=Infinity,right=-Infinity
 for(let i=0;i<pos.length;i+=3){left=Math.min(left,pos[i]);right=Math.max(right,pos[i])}
 const factor=width*.001/(right-left)
 for(let i=0;i<pos.length;i+=3){pos[i]=(pos[i]-(left+right)/2)*factor;pos[i+1]*=factor}
 return {position:new Float32Array(pos),uv:new Float32Array(uv),index:new Uint32Array(faces)}
}
