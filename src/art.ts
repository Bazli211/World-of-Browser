// Original pixel art. The landscape is cached and only the small foreground is animated.
type C = CanvasRenderingContext2D
export function box(c:C,x:number,y:number,w:number,h:number,colour:string){
  c.fillStyle=colour;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))
}
export function disk(c:C,x:number,y:number,rx:number,ry:number,col:string){
  for(let i=-ry;i<=ry;i++){
    const d=Math.round(Math.sqrt(1-i*i/(ry*ry))*rx)
    box(c,x-d,y+i,d*2+1,1,col)
  }
}
export function glow(c:C,x:number,y:number,r:number,col:string){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00')
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
}
export function rng(seed:number) {
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
}
export function sprite(c:C,rows:string[],x:number,y:number,palette:string[],scale=1,flip=false){
  for(let j=0;j<rows.length;j++)
    for(let i=0;i<rows[j].length;i++){
      const ch=rows[j][i]
      if(ch!=='.'&&ch!==' ') box(c,x+(flip?rows[j].length-i-1:i)*scale,y+j*scale,scale,scale,palette[parseInt(ch,16)])
    }
}
const gold=['#27172d','#8e462b','#d0833c','#ffce67','#fff3b2']
const icons:Record<string,[string[],string[]]>={
  crown:[['......4......','.....434.....','4.....3.....4','32...232...23','232.23432.232','.33333233333.','.32432223423.','.22223332222.','..444333333..','..222222222..'],gold],
  die:[['..2222222..','.244444442.','24433333342','24311331132','24311331132','24333333332','24311331132','24311331132','24333333332','.233333332.','..2222222..'],gold],
  Human:[['......44......','....433344....','...43332224...','..4433221224..','.443332211124.','.433322211124.','.544443333334.','.411112211114.','.410012210014.','.430012210024.','.432012210124.','..3201221022..','...21.22.11...','......21......'],['#161427','#43425f','#747599','#a8bbd5','#e0eeff','#fff5b9']],
  Demon:[['.4..........4.','.34........43.','.234..33..432.','.123333333321.','..1234333321..','..3323333233..','..3112222113..','..1551221551..','..2152112512..','..3212222123..','...21111112...','...24133142...','....122221....','.....1111.....'],['#25142a','#4f1e39','#a53146','#eb5352','#ffae76','#ffee87']],
  Fire:[['.......3......','......33......','......233.....','.....3223..3..','....332234.2..','..3.32222323..','..33222222223.','.322223322223.','.322234432223.','.222344433222.','.122344443221.','..1234554321..','...12344321...','.....2222.....'],['#290e20','#be3740','#ff6127','#ffad26','#ffe065','#fff9cd']],
  Water:[['......44......','......34......','.....3344.....','....333234....','....433223....','...43322223...','..4333222223..','..4332222123..','.44322221112.','.43322211112.','.34222111122.','..344211123...','...3343333....','.....3333.....'],['#281933','#2352ad','#298ee4','#58ccff','#bdfaff']],
  Earth:[['.........54...','......44444...','...54444443...','..4443333334..','.343334543332.','.333445223332.','..3452122223..','..432123332...','.33223443332..','.22233322111..','...13212121...','....122112....','.....1111.....'],['#322234','#674538','#a27749','#6ba341','#b5d753','#ebf892']],
  Air:[['........334...','.......4..34..','..........34..','....4444433...','..............','..4444444444..','.........2234.','..344444.3.33.','......334.33..','...33..34.....','....3333......'],['#222033','#48a996','#6dddb7','#a3f5dd','#e8ffff']],
  sound:[['....4...3..','...44....3.','..444.3...3','44444..3..3','44444..3..3','44444..3..3','..444.3...3','...44....3.','....4...3..'],gold],
  mute:[['....4......','...44......','..444.3...3','44444..3.3.','44444...3..','44444..3.3.','..444.3...3','...44......','....4......'],gold],
  book:[['.333..333.','3433333333','3444343343','3434342333','3444343343','3434342333','3444343343','3333333333','....3.....'],gold],
  arrow:[['......3...','.......3..','........3.','3333333333','........3.','.......3..','......3...'],['','','','#41232a']]
}
export function icon(c:C,id:string) {
  const [rows,p]=icons[id]
  sprite(c,rows,Math.floor((16-rows[0].length)/2),Math.floor((16-rows.length)/2),p)
}
const glyphs:Record<string,string>={
 W:'f1e/64c/64c/64c/6ec/6ec/6ac/3b8/3b8/318/318',
 O:'1fc/30e/607/e07/e07/e07/e07/e07/706/38c/1f8',
 R:'7fc/306/307/307/306/3fc/338/31c/31c/30e/78f',
 L:'78/30/30/30/30/30/30/30/31/33/7f',
 D:'7f8/30c/30e/307/307/307/307/307/30e/31c/7f8',
 B:'3fc/186/187/187/186/1fc/186/187/187/18e/3fc',
 S:'0fe/183/303/380/1e0/07c/01e/007/307/386/1fc',
 E:'1ff/0c3/0c1/0c4/0c4/0fc/0c4/0c4/0c1/0c3/1ff'
}
export function logo(c:C){
  const text=(s:string,y:number)=>{
    const lines=s.split('').map(l=>glyphs[l].split('/').map(n=>parseInt(n,16).toString(2)))
    const widths=lines.map(l=>Math.max(...l.map(n=>n.length)))
    const left=Math.round((110-widths.reduce((a,b)=>a+b+1,0)+1)/2)
    const draw=(ox:number,oy:number,col:string)=>{
      let x=left
      lines.forEach((l,i)=>{
        l.forEach((row,j)=>{
          const colour=col||['#fffde3','#fff8ce','#fff3bd','#fff1bc','#ffe8a6','#ffdf89','#ffd574','#ffc969','#ffba56','#f6aa52','#ffe7a3'][j]
          row.padStart(widths[i],'0').split('').forEach((bit,k)=>{if(bit==='1')box(c,x+k+ox,y+j+oy,1,1,colour)})
        })
        x+=widths[i]+1
      })
    }
    for(let i=-1;i<=1;i++)for(let j=-1;j<=3;j++)draw(i,j,'#28162d')
    draw(0,2,'#753645');draw(0,1,'#ab512f');draw(0,0,'')
  }
  text('WORLD',2);text('BROWSER',24)
  for(let i=0;i<2;i++){
    const x=i?63:22
    box(c,x,18,25,1,'#3b213b');box(c,x,17,25,1,'#fac075')
    disk(c,i?90:19,17,1,1,'#ffe7a7')
  }
  const of=['.333..3333','3...3.3...','3...3.333.','3...3.3...','.333..3...']
  sprite(c,of,50,16,gold);sprite(c,of,50,15,['','','','#fff4c8'])
}
export function vista(c:C,w:number,height:number) {
  const rand=rng(777),r=(n:number)=>Math.floor(rand()*n)
  const mid=Math.round(.408*w), horizon=139
  const sky=c.createLinearGradient(0,0,0,height)
  for(const [p,v] of [[0,'#171737'],[.18,'#473264'],[.31,'#a3547a'],[.42,'#fc8470'],[.51,'#ffcd83'],[.62,'#fff2ad'],[1,'#573556']] as const)sky.addColorStop(p,v)
  c.fillStyle=sky;c.fillRect(0,0,w,height)
  for(let i=0;i<210;i++){
    const x=r(w),y=r(85)
    box(c,x,y,1,1,['#ffe4b2','#f2aed2','#cec2fc99'][r(3)])
    if(i%25===0){box(c,x-1,y,3,1,'#fff8c9');box(c,x,y-2,1,5,'#fff8c9')}
  }
  glow(c,mid,119,88,'#ffae5fdf')
  disk(c,mid,119,20,20,'#ffde83');disk(c,mid,119,18,18,'#fff4b5')
  // Long layered banks of low clouds.
  for(let i=0;i<60;i++){
    const x=r(w+60)-30,y=48+r(73),sz=3+r(15)
    if(Math.abs(mid-x)<30&&y>93)continue
    for(let j=0;j<5;j++){
      const d=x+r(sz*2),k=y+r(4),v=1+r(4)
      box(c,d,k,sz+r(6),v,y<83?'#d16a92a6':'#ffae7b')
      box(c,d-2,k+v,sz+r(9),1,y<83?'#ff987d90':'#ffdf91')
    }
  }
  for(let i=0;i<8;i++)box(c,mid-30+r(37),113+r(21),10+r(22),1,'#ffc579b3')
  function pine(x:number,y:number,size:number,col:string,hilite?:string){
    box(c,x,y-size,1,size,col)
    for(let k=1;k<size-1;k++){
      const span=Math.floor(k*(.135+.15*((k+2)%5)/5))
      const l=span+r(1+span*.5),j=y-size+k
      box(c,x-l,j,l+span+1,1,col)
      if(hilite&&r(4)===0)box(c,x+span,j,1+r(2),1,hilite)
    }
  }
  const ridge=(y:number,amp:number,col:string,light:string,trees=0)=>{
    let last=0
    for(let i=0;i<w;i++){
      last=last*.93+(rand()-.5)*2.5
      const d=(i-mid)/w
      const h=Math.round(y-amp*(Math.abs(d)*2.6+.29*Math.sin(i*.052+y)+.12*Math.sin(i*.143)+.09*Math.cos(i*.11-y))+last)
      box(c,i,h,1,height-h,col)
      box(c,i,h,1,r(3)+1,light)
      if(trees&&r(4)===0)pine(i,h+2,4+r(trees),col)
    }
  }
  ridge(145,30,'#d06b79','#fa9874')
  ridge(149,26,'#994e72','#c67083')
  function castle(x:number,y:number,s:number){
    const dark='#53365e',hi='#844363'
    function tower(dx:number,sy:number,wide:number,roof:number){
      const left=x+dx,top=y-sy
      box(c,left,top,wide,sy,dark);box(c,left,top,2,sy,hi)
      for(let i=1;i<=roof;i++){
        const a=Math.floor((wide+3)*i/roof/2)
        box(c,left+Math.floor(wide/2)-a,top-roof+i,1+2*a,1,'#482c57')
      }
      box(c,left+Math.floor(wide/2),top-roof-4,1,6,dark)
      if(roof>9){box(c,left+Math.floor(wide/2)+1,top-roof-4,5,2,'#b1394c');box(c,left+Math.floor(wide/2)+5,top-roof-3,3,2,'#a6384b')}
      for(let j=3;j<sy-2;j+=5)if(r(3))box(c,left+2,top+j,1,2,'#ffc376')
    }
    tower(-12,11,5,7);tower(-7,21,6,10);tower(-2,27,8,15);tower(5,16,6,9);tower(10,9,5,5)
    box(c,x-15,y-6,32,10,dark)
    for(let i=-15;i<17;i+=3)box(c,x+i,y-8,2,2,dark)
    for(let i=0;i<s;i++)box(c,x-16-i,y+i,34+2*i,1,dark)
  }
  castle(Math.floor(w*.521),128,32)
  ridge(155,22,'#553761','#7e4770',8)
  // Water mirrors the sky in broken bands. Banks close around a winding inlet.
  for(let y=horizon;y<height;y++){
    const k=y-horizon
    const x=mid+Math.round(9*Math.sin(.132*k)+k*.08)
    const half=9+Math.floor(k*.67)+r(4)
    box(c,x-half,y,half*2,1,k<10?'#fb9c7f':k<21?'#c06f87':k<42?'#8b5d87':'#4c4675')
    box(c,x-5+r(6),y,r(10)+1,1,k<22?'#ffe29b':'#e09288')
    for(let j=0;j<4;j++)box(c,x-half+r(half*2),y,1+r(7),1,'#ffc28788')
  }
  for(let side of [-1,1]){
    for(let layer=0;layer<3;layer++){
      const col=['#43305b','#30254d','#211d3b'][layer]
      let walk=0
      for(let i=0;i<w*.7;i++){
        const x=mid+side*(i+15+layer*13)
        walk=.87*walk+(rand()-.5)*2
        const y=Math.round(154+layer*21-i*.38+Math.cos(.11*i+layer)*4+walk)
        // A sloping bank keeps the two sides of the valley distinct.
        const end=Math.min(height,155+layer*22+i*.86+5*Math.sin(i*.24+side)+walk)
        box(c,x,y,1,end-y,col)
        if(i%2===0)pine(x,y+2,4+r(4+Math.min(i*.18,layer*9+4)),col)
      }
    }
  }
  for(let i=0;i<12;i++)pine(r(w*.14),225,55+r(86),'#17152f','#543255')
  for(let i=0;i<12;i++)pine(w-1-r(w*.15),223,60+r(86),'#17152f','#543255')
  // Foreground cliff with moss, wildflowers and layered basalt.
  for(let x=0;x<w;x++){
    const d=x/w
    const y=Math.round(d<.31?196+3*Math.sin(x/16)+r(2):d<.335?200+r(3):d<.358?211+r(3):d<.385?227+r(3):239+r(5))
    box(c,x,y,1,height-y,'#100f25')
    box(c,x,y,1,3+r(14),'#291b35')
    if(r(4)===0)box(c,x,y+1,1+r(5),4+r(5),'#41233e')
    box(c,x,y-1,1,3+r(4),'#682c48')
    box(c,x,y-1,1,1+r(2),'#cb5748')
    if(r(3)===0){
      const k=r(6)+1
      box(c,x,y-k,1,k,'#ab4145')
      box(c,x+1,y-k-1,1,2,'#f1824f')
      if(k>4)box(c,x,y-k-2,1,1,'#ffdb70')
    }
  }
  for(let x=0;x<w;x++){
    const h=Math.max(0,15+12*Math.sin(x/26)+r(6)-18*Math.sin(x/68))
    box(c,x,height-h,1,h,'#100f23')
    if(r(3)===0)box(c,x,height-h,1,3,'#261734')
  }
  // Clusters of leaves silhouetted against the stars.
  for(const side of [0,1])for(let i=0;i<150;i++){
    const x=r(54),y=r(58-x)+4
    disk(c,side?w-x:x,y-11,3+r(7),2+r(5),i<60?'#302044':'#13132c')
  }
  for(let i=0;i<6;i++){
    const x=mid-54+r(36),y=95+r(20)
    box(c,x,y,1,1,'#643850');box(c,x+1,y+1,2,1,'#643850');box(c,x+3,y,1,1,'#643850')
  }
}
const armour=[
'.........00000.......',
'.......004444400.....',
'......03333445540....',
'.....0233433445540...',
'.....0234333444450...',
'....002333334444400..',
'....023223333345550..',
'.....0120000000000...',
'......01210000000....',
'......01223010230....',
'......01223010230....',
'.......011210120.....',
'......000111000......',
'.....06667777880.....',
'....067888887760.....',
'....000677760000.....',
'...03440011234440....',
'..0345554033344450...',
'..0233344302343330...',
'..011222203322220....',
'...01221012332120000.',
'...011210123321034440',
'...023330111110222220',
'...01221088878000000.',
'....000001111120.....',
'.....01221001220.....',
'.....01221001220.....',
'....0123300012330....',
'....011220..01120....',
'...012220...012230...',
'...012220...0122220..',
'...000000...0000000..']
const horns=[
'..0...............0..',
'..04.............40..',
'..034...........430..',
'..02340000000004320..',
'...023322333333320...',
'....0112222222110....',
'.....011221122210....',
'.....012110001220....',
'......01188008810....',
'......01177007710....',
'......01111111210....',
'.......011222210.....',
'.......00111100......']
const cloak=['#26162f','#491f39','#89263e','#cf393b','#f96840','#ffb654']
export function champion(c:C,w:number,t:number,race:number,element:number,tint:string) {
  const x=Math.round(w*.22),y=132
  const wave=(n:number)=>Math.round(Math.sin(n*.15+t*.003)*2)
  disk(c,x+1,197,26,2,'#130e20')
  for(let j=0;j<31;j++){
    const left=x-11-j*.87+wave(j),width=x-left-1
    box(c,left,y+28+j,width,1,cloak[0]);box(c,left+2,y+28+j,width-2,1,cloak[j<21?2:1])
    box(c,left+4+j*.22,y+28+j,2+Math.sin(j*.15)*2,1,cloak[3])
  }
  for(let j=0;j<39;j++){
    const y1=y+29-10*j/39+wave(j)
    box(c,x-3-j,y1,1,5,cloak[0]);box(c,x-3-j,y1+1,1,3,cloak[j<26?3:2])
    box(c,x-3-j,y1,1,1,cloak[4])
    if(j>21)box(c,x-3-j,y1+5+(j-21)*.31,1,2,cloak[3])
  }
  // Plume and a steel blade catching the sun.
  if(!race)for(let j=0;j<27;j++){
    const dy=y-5+j*.32+wave(j)+Math.abs(j-9)*.48
    box(c,x+1-j,dy,1,7-j*.18,cloak[2])
    box(c,x+1-j,dy,1,3-j*.07,cloak[4])
  }
  for(let j=0;j<24;j++){
    box(c,x-11-j,y+47+j*.71,6,2,'#151328')
    box(c,x-10-j,y+47+j*.71,4,1,'#9798b6')
    box(c,x-10-j,y+46+j*.71,2,1,'#ffce86')
  }
  for(let j=-4;j<=4;j++)box(c,x-11+j,y+47+j,2,2,'#e89d52')
  const palette=['#161329','#39304b','#625779','#8d8ca8','#ddd5db','#fff3c3','#88233c','#eb4136','#ffa746']
  if(race)palette.splice(1,5,'#3f1b3a','#802744','#c33c4b','#ff8959','#ffe065')
  sprite(c,race?[...horns,...armour.slice(13)]:armour,x-21,y,palette,2)
  const orbX=x+16,orbY=y+32+wave(0)
  glow(c,orbX,orbY,19,tint+'ac')
  const el=icons[['Fire','Water','Earth','Air'][element]]??icons.crown
  sprite(c,el[0],orbX-7,orbY-7,el[1])
  const random=rng(122)
  for(let i=0;i<55;i++){
    const sx=random()*w,sy=random()*100
    const rise=(sy+t*.008)%85
    const near=i<12
    const px=near?orbX+Math.sin(i+rise*.17)*9:sx+wave(i)
    const py=near?orbY-rise*.38:220-rise
    const col=near?tint:'#ffac56'
    if(i%3===0)glow(c,px,py,4,col+'88')
    box(c,px,py,1,1,col)
  }
}
