import { affinityOf, creature } from './extensions.ts'
import { follower } from './pets.ts'
import { ring } from './arena.ts'
import type { Duel } from './arena.ts'
import { player, region } from './engine.ts'
import { data, camp, tile, spec, gates } from './regions.ts'
import type { Frame } from './camera.ts'
import type { XY } from './regions.ts'
import type { World, Effect } from './engine.ts'
import { rng, disk, box, glow, sprite } from './art.ts'

/* #standard
import { ground } from './regions.ts'
const windows=new WeakMap<HTMLCanvasElement,{key:string,source:object}>()
#end */
type C = CanvasRenderingContext2D
const foe=[
  ['...00000...','..0223320..','.023442220.','02222222220','03122122230','03122122230','02222222220','.011111110.','..0000000..'],
  ['0.........0','00.......00','020.0.0.020','02301110230','02211111220','.011414110.','..0111110..','..0.010.0..','.....0.....'],
  ['.0.....0....','.20...02..0.','.3200023.02.','02233222023.','03422342220.','02122121220.','02211223310.','.033322110..','..01100110..','..00...00...']
]
const palettes=[['#14242e','#24565b','#66bb79','#aeeb88','#cef9d5'],['#21152d','#55386a','#a362aa','#d898d6','#ffa572'],['#301d35','#894250','#df704c','#ffb356','#ffeb94']]
let steel=true
export function visibleBlade(){return steel}
export function toggleSteel(){steel=!steel}
const heroBody=['...00000...','..0333340..','.033234340.','.032333440.','.011111110.','.011414110.','..0211110..','.055555550.','03352225330','02203330220','.100444001.','..0332330..','..0200020..','..00...00..']
const tree=['.......1.......','......131......','......132......','.....13321.....','....1333221....','...113322211...','....2333221....','...133432221...','..13433222221..','.1133322221211.','...133332221...','..13332322221..','.1332222221221.','113221221222111','..11112211111..','.....0550......','......550......','......110......']
function glyph(c:C,s:string,x:number,y:number,colour:string,size=14){
  c.font='bold '+size+'px monospace'
  c.textAlign='center';c.fillStyle=colour;c.fillText(s,x,y)
}
/* #standard
export function background(w:World,ascii:boolean,frame?:Frame,surface?:HTMLCanvasElement) {
#classic */
export function background(w:World,ascii:boolean) {
// #end
  const rmap=region(w),W=rmap.width,H=rmap.height
  const biome=spec(rmap).biome,hot=biome==='cinder',ice=biome==='frost'
/* #standard
  const base=surface??document.createElement('canvas')
  if(!frame&&ground(rmap))return base
  const x0=frame?.x??0,y0=frame?.y??0,cols=frame?.cols??W,rows=frame?.rows??H
  base.width=cols*16;base.height=rows*16
#classic */
  const base=document.createElement('canvas')
  base.width=W*16;base.height=H*16
// #end
  const c=base.getContext('2d')!
/* #standard
  c.translate(-x0*16,-y0*16)
  let rand=rng(rmap.seed)
  const r=(n:number)=>Math.floor(n*rand())
  function cell(i:number,j:number){
    if(frame)rand=rng(rmap.seed^Math.imul(i,73856093)^Math.imul(j,19349663))
    return tile(rmap,{x:i,y:j})
  }
#classic */
  const rand=rng(rmap.seed), r=(n:number)=>Math.floor(n*rand())
// #end
  const colours:Record<string,string>={'#':'#61a562','O':'#b69da5','~':'#59bcde','=':'#dea869',',':'#5c9662','.':'#345245',':':'#b69368'}
/* #standard
  for(let j=y0;j<Math.min(H,y0+rows+1);j++)for(let i=x0;i<x0+cols;i++){
    const x=i*16,y=j*16,k=cell(i,j)
#classic */
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const x=i*16,y=j*16,k=rmap.terrain[j][i]
// #end
    if(ascii){box(c,x,y,16,16,'#111724');glyph(c,k,x+8,y+13,colours[k]);continue}
    const road=k===':'||k==='=', water=k==='~', purple=hot||!ice&&i>=Math.ceil(W/2)
    const grass=hot?['#482e3a','#502e3b','#54343e','#9c4a3c','#342036']:ice?['#427184','#466f81','#517c8c','#9ec8cf','#2d5666']:purple?['#53435a','#554458','#5c4658','#775467','#41354f']:['#30534a','#34554b','#385b4c','#517353','#2b493f']
    box(c,x,y,16,16,water?(hot?'#b44129':ice?'#4b94b4':'#225577'):road?'#956453':grass[r(3)])
    if(water){
      for(let f=0;f<5;f++)box(c,x+r(11),y+r(15),2+r(4),1,hot?(r(3)?'#ff852e':'#ffe096'):r(3)?'#387f98':'#6badae')
      for(const dx of [-1,1])if(tile(rmap,{x:i+dx,y:j})!=='~'){
        box(c,x+(dx<0?0:13),y,3,16,'#263645')
        box(c,x+(dx<0?3:12),y,1,16,hot?'#ff8330':'#42869b')
      }
    }else if(k==='='){
      for(let f=0;f<4;f++){
        box(c,x+f*4,y,1,16,'#563a44');box(c,x+f*4+1,y,1,16,'#c48d5d')
      }
      for(const a of [0,13]){box(c,x,y+a,16,3,'#3c2b3c');box(c,x,y+a,16,1,'#e7b16b')}
    }else if(road){
      for(let z=0;z<16;z++)box(c,x+r(14),y+r(15),2,1,r(2)?'#af7a56':'#80574d')
      for(const dy of [-1,1])if(tile(rmap,{x:i,y:j+dy})!==':')for(let z=0;z<13;z++)box(c,x+r(15),y+(dy<0?0:14),2,1+r(2),grass[r(3)])
    }else{
      for(let z=0;z<15;z++)box(c,x+r(15),y+r(15),1+r(2),1,grass[2+r(3)])
      for(let z=0;z<(k===','?5:1);z++){
        const u=x+2+r(12),v=y+3+r(12)
        box(c,u,v,1,2,grass[3]);box(c,u-1,v-1,1,2,grass[3]);box(c,u+1,v-1,1,2,grass[3])
        if(r(9)===0)box(c,u,v-2,1,1,purple?'#fa9993':'#fad080')
      }
    }
  }
/* #standard
  if(!ascii)for(let j=y0;j<Math.min(H,y0+rows+1);j++)for(let i=x0;i<x0+cols;i++){
    const x=i*16,y=j*16,k=cell(i,j),purple=hot||!ice&&i>=Math.ceil(W/2)
#classic */
  if(!ascii)for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const x=i*16,y=j*16,k=rmap.terrain[j][i],purple=hot||!ice&&i>=Math.ceil(W/2)
// #end
    if(k==='#'){
      disk(c,x+8,y+13,8,3,'#19162c77')
      if(hot){
        disk(c,x+7,y+10,7,5,'#261c30')
        for(let z=0;z<3;z++){
          const height=4+r(8),a=x+2+z*4
          box(c,a,y+12-height,4,height,'#682738')
          box(c,a,y+11-height,2,height-1,'#d14627')
          box(c,a+1,y+10-height,2,4,'#ffac5b')
        }
      }else sprite(c,tree,x+r(2),y-3,ice?['#142637','#1a3851','#467b98','#89bed3','#ebfcff','#364453']:purple?['#2e1f36','#291c37','#542e52','#924263','#d77475','#3d2936']:['#23212b','#132b32','#205042','#357250','#70a257','#492d30'])
    }else if(k==='O'){
      disk(c,x+7,y+11,7,4,'#222131')
      disk(c,x+7,y+9,6,5,'#474155')
      disk(c,x+6,y+7,5,4,'#7b7380');box(c,x+3,y+4,5,2,'#b39c99')
    }
  }
  for(let i=0;i<data.factions.length;i++){
    const {x,y}=camp(rmap,i)
    if(ascii)glyph(c,'+',x*16+8,y*16+13,'#ffe58c')
    else {
      const a=x*16,b=y*16
      disk(c,a+8,b+8,19,13,'#d89e5e31')
      box(c,a-4,b-9,1,20,'#432532')
      box(c,a-4,b-10,10,6,i?'#e75047':'#5596cd');box(c,a-4,b-10,9,1,'#ffd88b')
      for(let j=0;j<6;j++)box(c,a-4+j,b-4,1,3-Math.floor(j/2),i?'#c74955':'#3869b7')
      disk(c,a+8,b+10,7,4,'#4c343b')
    }
  }
  return base
}
export type Visual=Effect & {time:number}
export function paint(c:C,base:HTMLCanvasElement,w:World,v:Frame,ascii:boolean,now:number,effects:Visual[],goal?:XY){
  const rmap=region(w)
/* #standard
  const paged=ground(rmap)
  if(paged){
    const key=[v.x,v.y,v.cols,v.rows,ascii,rmap.roadblocks].join('/')
    const cached=windows.get(base)
    if(cached?.key!==key||cached.source!==paged){
      background(w,ascii,v,base)
      windows.set(base,{key,source:paged})
    }
  }
#end */
  const left=v.x*16,top=v.y*16,x0=Math.max(0,left),y0=Math.max(0,top)
  const width=Math.min(c.canvas.width,base.width),height=Math.min(c.canvas.height,base.height)
  const near=(p:XY)=>p.x>=v.x-2&&p.x<v.x+v.cols+2&&p.y>=v.y-2&&p.y<v.y+v.rows+2
  c.save()
  if(left<0||top<0)box(c,0,0,c.canvas.width,c.canvas.height,'#13101c')
  c.translate(-left,-top)
  c.beginPath();c.rect(x0,y0,width,height);c.clip()
/* #standard
  if(paged)c.drawImage(base,x0,y0)
  else
#end */
  c.drawImage(base,x0,y0,width,height,x0,y0,width,height)
  const step=Math.floor(now/180)
  if(!ascii)for(let i=0;i<data.factions.length;i++){
    const p=camp(rmap,i),x=p.x*16+8,y=p.y*16+8
    glow(c,x,y,24,'#ffae4d8a')
    disk(c,x,y,4,4,'#ff7434');disk(c,x,y,2,3,'#ffdc65')
    box(c,x+1,y-5,2,2+(step%3),'#ffcb45');box(c,x-1,y-7-step%3,1,1,'#ffdd70')
  }
  for(const gate of gates(w.regions,rmap.id)){
    const x=gate.x*16,y=gate.y*16
    if(ascii)glyph(c,'>',x+8,y+14,'#92fff8',16)
    else{
      glow(c,x+8,y+8,20,'#43f5fa99')
      disk(c,x+8,y+8,6,8,'#182942')
      disk(c,x+8,y+8,4,6,'#67dce4')
      disk(c,x+8,y+8,3,5,'#28537d')
      box(c,x+7,y+3+step%9,3,2,'#effffe')
      box(c,x+1,y+15,15,2,'#89f5ea')
    }
  }
/* #standard
  for(const s of paged?.sites??[]){
    if(!near(s)||s.kind==='camp'||s.kind==='gate'||rmap.roadblocks?.includes(s.id))continue
    const x=s.x*16,y=s.y*16
    const symbol=s.kind==='bridge'?'=':s.kind==='habitat'?'*':s.kind==='pass'?'^':s.kind==='settlement'?'+':'◆'
    if(!ascii){disk(c,x+8,y+8,7,7,'#282031');disk(c,x+8,y+8,6,6,'#49304b')}
    glyph(c,symbol,x+8,y+13,'#ffe392')
  }
#end */
  if(goal){
    c.strokeStyle='#ffd376';c.strokeRect(goal.x*16+.5,goal.y*16+.5,15,15)
  }
  const ink:Record<string,string>={burn:'#ff835b',chill:'#7ce1ff',root:'#b3cd77',push:'#c5a5ff',mud:'#cca56f',steam:'#f4ffff',flare:'#ffd36e'}
  for(const f of rmap.fields){
    const shade=ink[f.kind],x=f.x*16,y=f.y*16
    if(ascii)glyph(c,f.kind==='steam'?'~':f.kind==='mud'?'=':f.kind==='flare'?'*':'+',x+8,y+13,shade)
    else{
      box(c,x,y,16,16,shade+'42')
      box(c,x+3,y+11-step%3,4,2,shade);box(c,x+10,y+6+step%3,2,2,shade)
    }
  }
  const fort=w.civ.sites[w.regions.indexOf(rmap)]
  if(fort.tier){
    const pole=camp(rmap,rmap.controller%2),x=pole.x*16,y=pole.y*16
    if(ascii)glyph(c,String(fort.tier),x+15,y+1,'#ffe299')
    else{
      box(c,x+13,y-6,1,13,'#ffdda5')
      box(c,x+14,y-6,4+fort.tier,5,['#78bcff','#ff8779'][rmap.controller]??'#dab0ff')
    }
  }
  for(const p of rmap.patches)glyph(c,'*',p.x*16+8,p.y*16+13,'#ff8734')
  for(const b of rmap.beasts){
    if(b.spawn||!near(b))continue
    const x=b.x*16,y=b.y*16,type=creature(w,rmap,b)
    if(b.boss&&!ascii)glow(c,x+8,y+8,22,'#ff4b6188')
    if(ascii)glyph(c,type.glyph,x+8,y+13,'#ff8867')
    else{
      disk(c,x+8,y+13,6,2,'#130e2355')
      const skin=type.sprite
      sprite(c,foe[skin],x+2,y+3+((step+b.id)%2),b.kind>=data.beasts.length?palettes[2]:palettes[skin])
      box(c,x+6,y,5,1,'#ff7362')
    }
    if(b.boss)glyph(c,b.hp*2<=type.hp?'!':'♛',x+8,y-3,b.hp*2<=type.hp?'#ff7158':'#ffe182',13)
    if(b.hp<type.hp){
      box(c,x+2,y-1,12,2,'#1b1125');box(c,x+2,y-1,b.hp/type.hp*12,1,'#ff7860')
    }
    if(b.burned>rmap.clock)box(c,x+2,y+5,2,3,'#ff933d')
    if(b.chilled>rmap.clock||b.rooted>rmap.clock)box(c,x+2,y+13,12,2,b.chilled>rmap.clock?'#7bd9ee':'#ceb268')
  }
  for(const h of [...w.heroes].sort((a,b)=>Number(a.mode==='active')-Number(b.mode==='active'))){
    if(h.regionId!==rmap.id||h.mode==='dormant'||!near(h))continue
    const x=h.x*16,y=h.y*16,hero=h===player(w),tint=affinityOf(w,h).color
    if(hero){
      follower(c,h,ascii,now,w.tick,w)
      glow(c,x+8,y+8,22,'#ffca4477')
      for(const a of [0,1])for(const b of [0,1]){
        box(c,x-1+a*14,y-1+b*17,4,1,'#ffdd76');box(c,x-1+a*17,y-1+b*14,1,4,'#ffdd76')
      }
    }
    shield(c,w,h,x+8,y+8,9)
    if(ascii)glyph(c,hero?'@':h.race?'D':'H',x+8,y+14,hero?'#ffe182':tint,16)
    else{
      disk(c,x+8,y+14,7,2,'#100e2277')
      const rows=h.race?['.3.......3.','.230000032.','.023333320.',...heroBody.slice(3)]:heroBody
      sprite(c,rows,x+2,y+1,['#1e142b','#2e273f',h.race?'#a74460':'#76799b',h.race?'#ff7657':'#d1d9e9','#fff0b2',tint],1,h.face<0)
      if(hero&&steel)box(c,x+(h.face<0?0:14),y+2,1,6,'#ffecb9')
      box(c,x+(h.face<0?0:14),y+7,2,3,tint)
    }
    const crown=w.crowns.includes(h.id)
    if((hero||crown||h.owned)&&x>=x0&&x<x0+width&&y>=y0&&y<y0+height){
      const label=hero?'YOU':h.name.slice(0,9)
      const lx=Math.max(x0+26,Math.min(x0+width-26,x+8)), ly=y<y0+19?y+26:y-4
      const wid=label.length*5+6
      box(c,lx-wid/2,ly-7,wid,9,'#191422e6')
      glyph(c,label,lx,ly,hero?'#ffe192':'#e0cef1',8)
      if(crown)glyph(c,'♛',lx,ly-8,'#ffcf5d',10)
    }
  }
  for(const e of effects){
    const x=e.x*16+8,y=e.y*16+8,t=(now-e.time)/600
    if(e.kind==='burst'){
      c.strokeStyle=e.tint;c.lineWidth=2;c.globalAlpha=1-t
      c.beginPath();c.arc(x,y,Math.max(1,54*t),0,2*Math.PI);c.stroke();c.globalAlpha=1;c.lineWidth=1
    }else if(e.kind==='bolt'){
      if(t<.35){glow(c,x,y,9,e.tint+'c0');box(c,x-2,y-2,5,5,e.tint);box(c,x-1,y-1,2,2,'#fff3bd')}
    }else if(e.label){
      const yy=y-9-Math.floor(t*12)-(e.kind==='level'?10:0)
      glyph(c,e.label,x+1,yy+1,'#161321',9);glyph(c,e.label,x,yy,e.tint,9)
    }
  }
  c.restore()
}

// The same 15 × 9 arena is used on every map and for both factions.
function shield(c:CanvasRenderingContext2D,w:World,h:World['heroes'][number],x:number,y:number,r:number){
  if(h.build.block<=w.tick&&h.build.veil<=w.tick)return
  c.strokeStyle=h.build.veil>w.tick?'#e9b2ff':'#9ae6c8'
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke()
}
export function paintArena(c:C,w:World,d:Duel,ascii:boolean,now:number){
  const lead=player(w),S=24
  const x=(p:XY)=>p.x*S+S/2,y=(p:XY)=>p.y*S+S/2
  for(let j=0;j<ring.height;j++)for(let i=0;i<ring.width;i++){
    const rim=!i||!j||i===ring.width-1||j===ring.height-1
    box(c,i*S,j*S,S,S,'#171528')
    box(c,i*S,j*S,S-1,S-1,rim?'#493249':(i+j)%2?'#2f263e':'#342942')
    if(rim)glyph(c,'·',i*S+12,j*S+16,'#f2b86c')
  }
  const centre=c.canvas.width/2
  if(!ascii){
    glow(c,centre,108,82,'#a957493f')
    for(const radius of [48,52,89]){
      c.beginPath();c.strokeStyle='#b79b654d';c.arc(centre,108,radius,0,Math.PI*2);c.stroke()
    }
    glyph(c,'♛',centre,120,'#95745355',40)
  }
  for(const f of d.fighters){
    const h=w.heroes[f.id-1],mine=h===lead,tint=affinityOf(w,h).color
    const cx=x(f),cy=y(f)
    shield(c,w,h,cx,cy,11)
    if(ascii)glyph(c,mine?'@':'R',cx,cy+6,mine?'#ffdc7b':tint,18)
    else{
      glow(c,cx,cy,19,tint+'66')
      disk(c,cx,cy+7,9,3,'#181221')
      if(mine&&steel)box(c,cx+(cx>centre?-7:6),cy-6,1,7,'#ffecb9')
      sprite(c,heroBody,cx-5,cy-6,['#130d26','#302541',mine?'#a66b36':'#99455c',mine?'#ffe08c':'#e87681','#fff3be',tint],1,cx>centre)
    }
    if(d.age>0&&f.pulse>d.age+30){
      c.beginPath();c.strokeStyle=tint;c.arc(cx,cy,(36+d.age-f.pulse)*14,0,2*Math.PI);c.stroke()
    }
    const lx=Math.max(25,Math.min(c.canvas.width-25,cx)),ly=cy<25?cy+20:cy-11
    box(c,lx-24,ly-9,48,12,'#140d23')
    glyph(c,mine?'YOU':h.name.slice(0,9),lx,ly-1,mine?'#ffde7e':'#ffe5ee',8)
    box(c,lx-21,ly+1,42*f.hp/f.cap,2,mine?'#80d6a4':'#ff7869')
  }
  for(const shot of d.shots){
    const p=shot.path[0],colour=affinityOf(w,w.heroes[d.fighters[shot.side].id-1]).color
    if(ascii)glyph(c,'*',x(p),y(p)+6,colour)
    else{glow(c,x(p),y(p),12,colour+'bb');disk(c,x(p),y(p),4,4,colour);box(c,x(p)-1,y(p)-1,3,3,'#ffffee')}
  }
}
