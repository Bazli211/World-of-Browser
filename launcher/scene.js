// The Vale at dusk. Drawn once on the device, without downloaded assets.
;(()=>{
const p=document.getElementById('camp').getContext('2d')
let seed=126
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const box=(x,y,w,h,c)=>{p.fillStyle=c;p.fillRect(Math.floor(x),Math.floor(y),Math.ceil(w),Math.ceil(h))}
const dot=(x,y,c)=>box(x,y,1,1,c)
function disc(x,y,r,c){
 for(let i=-r;i<=r;i++){
   const w=Math.round(Math.sqrt(r*r-i*i))
   box(x-w,y+i,w*2+1,1,c)
 }
}
function haze(x,y,r,c){
 const g=p.createRadialGradient(x,y,1,x,y,r)
 g.addColorStop(0,c);g.addColorStop(1,'transparent')
 box(x-r,y-r,2*r,2*r,g)
}
const sky=p.createLinearGradient(0,0,0,300)
;['#0c182c','#1c4055','#3a6b79','#c28d89','#f9b87e','#215064','#0d2734'].forEach((c,i)=>sky.addColorStop(i/6,c))
box(0,0,384,416,sky)
for(let i=0;i<192;i++){
 const x=rand()*384,y=rand()*134
 dot(x,y,rand()>.6?'#ffe9bc':'#8ba9a9')
 if(i%21===0){box(x-2,y,5,1,'#9ed1c6');box(x,y-2,1,5,'#c3f0e1');dot(x,y,'#fffbd8')}
}
haze(228,78,96,'#ffe0a248')
disc(228,78,24,'#ffeac1')
for(let i=0;i<14;i++)disc(218+rand()*21,65+rand()*22,Math.round(rand()*4),'#f6d7ad')
for(let i=0;i<30;i++){
 const x=rand()*408-16,y=94+rand()*55
 for(let j=0;j<6;j++)box(x+j*9,y-Math.sin(j*.6)*3*rand(),rand()*46+4,rand()*2+1,i%2?'#d9afa261':'#efd5a638')
}
function ridge(peak,shade,light,texture){
 for(let x=0,i=1;x<384;x++){
  while(peak[i][0]<x)i++
  const [a,b]=peak[i-1],[c,d]=peak[i]
  const y=Math.round(b+(d-b)*(x-a)/(c-a)+rand()*3)
  box(x,y,1,215-y,d<b?shade:light)
  if(texture&&d>b)for(let j=0;j<1+rand()*24;j++)box(x-j,y+j,1,2,texture)
 }
}
ridge([[0,168],[70,112],[98,128],[154,83],[197,143],[214,132],[241,152],[288,118],[344,150],[384,100]],'#47566a','#836778','#b58c86')
ridge([[0,122],[90,167],[129,141],[217,197],[251,155],[288,166],[349,111],[384,137]],'#23475c','#355368','#436370')
function pine(x,y,h,c){
 box(x-h*.018,y-h,h*.035+1,h,c)
 for(let k=0;k<6;k++){
  const top=y-h+h*.12*k
  for(let i=0;i<h*.25;i++){
   const w=Math.floor(i*(.31+.06*k)*(.74+rand()*.36))
   box(x-w,top+i,w*2+1,1,c)
   if(i>h*.16)box(x-w,top+i,2,2,c)
  }
 }
}
function fort(x,y,w,h){
 const t=y-h
 box(x,t,w,h,'#203548');box(x+w*.66,t,w*.34,h,'#473f51')
 for(let j=0;j<w;j++)box(x+j,t-Math.min(j,w-j)*1.8,1,Math.min(j,w-j)*1.8+1,'#1b2f41')
 for(let j=3;j<w-1;j+=4)for(let r=5;r<h-3;r+=8)if(rand()>.45)box(x+j,t+r,1,3,'#fbc088')
}
fort(77,176,17,26);fort(96,169,12,43);fort(105,180,19,31);fort(122,179,9,18)
box(102,105,1,18,'#243b46');box(103,105,11,4,'#e5a270');box(112,107,5,3,'#e5a270')
for(let x=0;x<384;x++){
 const y=210-Math.pow(Math.abs(x-215)/48,1.4)*9-18*Math.sin(x/44)
 box(x,y,1,220-y,'#17394a')
 if(rand()>.4)pine(x,y+3,4+rand()*11,'#17394a')
}
const water=p.createLinearGradient(0,196,0,270)
water.addColorStop(0,'#d39c79');water.addColorStop(.38,'#47777a');water.addColorStop(1,'#285263')
box(0,198,384,100,water)
for(let i=0;i<960;i++){
 const x=rand()*384,y=198+rand()*70
 box(x,y,1+rand()*12,1,Math.abs(x-217)<rand()*36?'#ffda997d':'#172b423f')
}
for(let x=0;x<384;x++){
 const y=223-Math.abs(x-204)*.26-10*Math.sin(x/24)
 if(y<203)box(x,y,1,203-y,'#102f3a')
 if(y<207&&rand()>.68)pine(x,y+1,rand()*32,'#102f3a')
 box(x,268-Math.abs(x-190)*.24+Math.sin(x/14)*5,1,200,'#0b212b')
}
for(let i=0;i<68;i++){
 const x=i%2?rand()*104:384-rand()*104
 pine(x,270+rand()*15,rand()*115+34,'#102f32')
}
for(const [x,h]of [[32,246],[64,198],[93,117],[308,133],[332,182],[374,252]])pine(x,283,h,'#081d25')
for(let x=0;x<384;x++){
 const y=279-Math.abs(x-196)*.12+Math.sin(x/22)*5
 box(x,y,1,185,'#11252a')
 box(x,y,1,2+rand()*4,'#325451')
 for(let j=0;j<4;j++)box(x,y+rand()*68,1+rand()*5,2,'#254043')
}
haze(194,272,95,'#ff943f99')
for(let i=0;i<74;i++)box(137+rand()*118,280+rand()*29,1+rand()*7,1,'#d38c533d')
function hero(x,y,flip,hair,cape,edge){
 const colors={k:'#0a1620',h:hair,c:cape,e:edge,s:'#f6b780',a:'#ebd7aa',b:'#593d3e'}
 const image=['    kkkk    ','   khhhhk   ','  khhhhhhk  ','  khhhhhhkk ',' khhhhhsssk ',' khhhhhsksk ','  khhhbsssk ','  kkceeeek  ','  kccccebk  ','  kcccceak  ',' kccccccebk ',' kccccccebk ','kccccccceak ','kcccccccebk ','kcccceeeekk ','keeeekkkbk  ',' kkbbkkkbk  ',' kkkk kkkk  ']
 image.forEach((line,r)=>[...line].forEach((k,i)=>{if(colors[k])box(x+(flip?11-i:i)*2,y+r*2,2,2,colors[k])}))
}
hero(138,245,false,'#4a2c34','#1d5555','#6bc6aa')
hero(226,243,true,'#d89e8a','#713340','#ed7954')
box(157,257,2,25,'#7f503c');box(156,252,4,7,'#fed792')
for(let i=0;i<9;i++)box(157-i*2,261+i,3,2,'#9ff5d5')
for(let i=0;i<17;i++){
 const a=i*Math.PI*2/17
 box(190+Math.cos(a)*17,278+Math.sin(a)*4,6,4,i%2?'#653d38':'#3f3538')
}
for(const [x,y,h]of [[181,279,12],[189,281,24],[196,279,15]]){
 for(let i=0;i<h;i++){
  const w=6-Math.floor(i/h*5)
  box(x+Math.sin(i/3)*2,y-i,w*2,1,'#fc7234')
  if(i<h*.7)box(x+2,y-i,w,1,'#ffde77')
 }
}
box(188,276,11,5,'#fff1ae')
for(let i=0;i<23;i++)box(182+rand()*28,250-rand()*34,1,rand()*2+1,'#ffbc6c')
for(let i=0;i<210;i++)box(rand()*384,309+rand()*107,8,3,'#091a20')
})()
