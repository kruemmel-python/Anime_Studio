// Painted architectural surfaces for the KR studio meshes, in a 10 x 5 m projection.
const colors={
 germany:['#18283c','#32455d','#ef543d','#ffc14c'],
 japan:['#483147','#f6c982','#522e27','#ef6453'],
 egypt:['#3c2228','#bc7843','#57322c','#ffe59a'],
 brazil:['#072d33','#177c73','#72bfa6','#ffa952'],
 india:['#240f32','#833450','#edb762','#ffda86'],
 norway:['#09132a','#184760','#55e3ce','#b2cdff'],
 mexico:['#762e38','#ea8650','#ffd07c','#47bdc9'],
 morocco:['#07233c','#136269','#efbb74','#e8e2bc']
}
export function mural(key){
 const canvas=document.createElement('canvas')
 canvas.width=2048;canvas.height=1024
 const c=canvas.getContext('2d')
 c.scale(2,2)
 const [dark,mid,ink,gold]=colors[key],tau=Math.PI*2
 let seed=414
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 function rect(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
 function path(pts,col,width=1,fill=false){
  c.beginPath();for(const [x,y] of pts)c.lineTo(x,y)
  c.lineWidth=width;c.strokeStyle=c.fillStyle=col
  if(fill)c.fill();else c.stroke()
 }
 function ring(x,y,r,col,w=1,fill=false){
  c.beginPath();c.arc(x,y,r,0,tau);c.strokeStyle=c.fillStyle=col;c.lineWidth=w
  if(fill)c.fill();else c.stroke()
 }
 function arch(x,y,r,col,w){
  c.beginPath();c.moveTo(x-r,512);c.lineTo(x-r,y);c.arc(x,y,r,Math.PI,tau);c.lineTo(x+r,512);c.lineWidth=w;c.strokeStyle=col;c.stroke()
 }
 function star(x,y,r,n,col,w){
  path(Array.from({length:2*n+1},(_,j)=>[x+r*(j%2?.54:1)*Math.cos(j*Math.PI/n),y+r*(j%2?.54:1)*Math.sin(j*Math.PI/n)]),col,w)
 }
 const light=c.createRadialGradient(512,249,0,512,249,508)
 light.addColorStop(0,mid);light.addColorStop(.46,mid);light.addColorStop(1,dark)
 rect(0,0,1024,512,light)
 if(key==='japan'){
  for(let x=0;x<=1024;x+=16)rect(x,0,.7,512,'#6e443426')
  for(let y=0;y<512;y+=32)rect(0,y,1024,.6,'#7d574d33')
  for(let layer=0;layer<5;layer++){
   let h=0,pts=[[0,512]]
   for(let x=0;x<=1024;x+=2){
    h=h*.93+(rand()-.5)*3
    pts.push([x,321+layer*31+43*Math.sin(x*.012+layer*2)+15*Math.sin(x*.044)+h])
   }
   path([...pts,[1024,512]],['#99565341','#7143574d','#6634477d','#482943ae','#382139'][layer],1,true)
  }

 }else if(key==='norway'){
  for(let i=0;i<800;i++)ring(rand()*1024,rand()*375,.15+rand()*.82,'#e1faffac',1,true)
  c.globalCompositeOperation='screen'
  for(let x=0;x<1024;x++){
   const h=244+Math.sin(x*.011)*40+27*Math.sin(x*.022)+13*Math.cos(x*.033)
   const g=c.createLinearGradient(x,h-138,x,h+16)
   g.addColorStop(0,'#426ee300');g.addColorStop(.83,'#54e6af99');g.addColorStop(1,'#44e3de00')
   c.globalAlpha=.5+rand()*.49
   path([[x-36,h-138],[x,h+16]],g,1.8)
  }
  c.globalAlpha=1;c.globalCompositeOperation='source-over'
  for(let i=0;i<3;i++){
   let pts=[[0,512]]
   for(let x=0;x<1060;x+=16)pts.push([x,357+i*45+31*Math.cos(.03*x+i)+rand()*28])
   path([...pts,[1060,512]],['#204258','#142c44','#091427'][i],1,true)
  }
 }else if(key==='germany'){
  for(let x=0;x<1024;x+=42)rect(x,0,.75,512,'#cedef023')
  for(let y=0;y<512;y+=42)rect(0,y,1024,1,'#cedef023')
  rect(345,100,38,352,ink);rect(427,317,296,88,'#264eaa')
  rect(421,162,28,186,'#111821');rect(286,308,451,10,'#f3d9b8')
  for(let r=38;r<120;r+=6)ring(628,260,r,'#ffe9b480',1)

 }else if(key==='brazil'){
  for(let i=0;i<24;i++)arch(553,387,130+i*6,'#83debb57',1)
  for(let i=0;i<34;i++){
   c.save();c.globalAlpha=.22;c.translate(i%2?744+rand()*99:220+rand()*98,280+rand()*257)
   c.rotate((i%2?-1:1)*(.35+rand()*1.7))
   const h=70+rand()*154
   for(let j=0;j<20;j++){
    const a=j/20*h,b=35*Math.sin(j/20*Math.PI)
    path([[-b,-a-19],[0,-a],[b,-a-19]],i%3?'#143f3dc9':'#60a75bbd',h/26)
   }
   path([[0,0],[0,-h]],'#e4cd6d8a',1.2);c.restore()
  }
 }else if(key==='egypt'){
  for(let y=0;y<512;y+=32){
   rect(0,y,1024,1,'#1b080a45')
   for(let x=y%64?0:55;x<1024;x+=110)rect(x,y,1,32,'#1b080a33')
  }
  for(let i=0;i<68;i++){
   let a=tau*i/68
   path([[512+82*Math.cos(a),228+82*Math.sin(a)],[512+227*Math.cos(a),228+227*Math.sin(a)]],'#ffe8a36e',1.6)
  }
  for(const r of [82,88,157])ring(512,228,r,gold,1.2)
  for(const x of [345,679])for(let i=0;i<14;i++)star(x,80+i*29,10,4,gold,1)
 }else if(key==='mexico'){
  for(let y of [145,381,410,439]){   for(let x=0;x<1024;x+=29){
    rect(x,y,28,28,x%2?gold:'#185f70')
    star(x+14,y+14,13,6,'#ffecb4',1.7)
   }
  }
 }else{
  const step=key==='morocco'?36:55
  for(let x=0;x<1070;x+=step)for(let y=0;y<555;y+=step){
   star(x,y,step*.59,8,key==='morocco'?'#ffcd8685':'#ffd48942',1)
   ring(x,y,step*.17,'#ffeab75e',1)
  }
  for(const x of [216,512,808])for(const i of [0,6,16,19])arch(x,286,122+i,i===6?dark:ink,i===6?8:1.6)
 }
 const shade=c.createLinearGradient(0,0,0,512)
 shade.addColorStop(0,'#090819b0');shade.addColorStop(.46,'#09081900');shade.addColorStop(1,'#0709179f')
 rect(0,0,1024,512,shade)
 const pixels=c.getImageData(0,0,2048,1024)
 for(let i=0;i<pixels.data.length;i+=4){
  const n=rand()*11-5.5
  for(let j=0;j<3;j++)pixels.data[i+j]+=n
 }
 c.putImageData(pixels,0,0)
 return canvas
}

