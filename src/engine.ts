// A tick is 100 ms. All simulation state, including pending attacks, is serialisable.
import base from '../content/base.json' with { type: 'json' }

export const W = 35
export const H = 21
export const HZ = 10
export const MAX = 8
export const data = base
const { factions, elements, beasts } = data
export type XY = {x:number, y:number}
export type Mode = 'active' | 'auto' | 'dormant'
export type Hero = XY & {
  id:number, name:string, race:number, faction:number, affinity:number, mode:Mode, owned:boolean,
  level:number, xp:number, kills:number, points:number, power:number, guard:number, hp:number,
  move:number, cooldown:number, burst:number, trial:number, wins:number, falls:number, face:number
}
export type Beast = XY & {id:number, kind:number, hp:number, move:number, strike:number,
  spawn:number, rooted:number, chilled:number, burned:number, source:number }
export type World = {
  v:number, pack:string, seed:number, rng:number, tick:number, terrain:string[], heroes:Hero[],
  beasts:Beast[], crowns:number[], news:{time:number, msg:string}[],
  bolts:{path:XY[],owner:number, target:number}[], patches:(XY & {end:number,owner:number})[]
}
export type Action = {dx?:number,dy?:number,attack?:boolean,burst?:boolean,goal?:XY, prey?:number}
export type Effect = XY & {label:string,tint:string,kind:string}
export const dist = (a:XY,b:XY) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
export const key = (p:XY) => p.y * W + p.x
export const tile = (w:World,p:XY) => w.terrain[p.y]?.[p.x] || '#'
export const open = (w:World,p:XY) => !'#~O'.includes(tile(w,p))
export const player = (w:World) => w.heroes.find(h=>h.mode==='active')!
export const maxHP = (h:Hero) => 90 + 10*h.level + h.guard*20
export const needed = (h:Hero) => 32 + 12*h.level
export const day = (w:World) => 1 + Math.floor(w.tick/600)
export const ready = (w:World,h:Hero) => h.mode!=='dormant' && h.level>=3 && h.trial<=w.tick
export const atCamp = (h:Hero) => dist(h,camp(h.faction))<=1
export const camp = (i:number) => ({x:factions[i].camp[0], y:factions[i].camp[1]})
export const validName = (s:string) => typeof s==='string' && /^[\p{L}\p{N}][\p{L}\p{N} '\-]{0,15}$/u.test(s) && s===s.trim()
const announce = (w:World,msg:string) => {
  w.news.unshift({time:w.tick,msg})
  if(w.news.length>80) w.news.pop()
}
function random(w:World, n:number) {
  w.rng = (Math.imul(1664525,w.rng)+1013904223)>>>0
  return Math.floor(w.rng / 4294967296 * n)
}
function makeTerrain(w:World) {
  for(let y=0;y<H;y++) {
    const river=17 + Math.round(1.65*Math.sin(y*.49))
    let row=''
    for(let x=0;x<W;x++){
      const r=random(w,100)
      const crossing = [5,10,15].includes(y)
      const lane = (crossing && x>=5 && x<=29) || ((x===5||x===29) && y>=5 && y<=15)
      const near = dist({x,y},camp(0))<=3 || dist({x,y},camp(1))<=3
      row += (!x||!y||x===W-1||y===H-1) ? '#' :
        Math.abs(x-river)<=(y%6===2?1:0) || x===river+1 ? (crossing?'=':'~') :
        lane ? ':' : near ? '.' : r<10 ? '#' : r<14 ? 'O' : r<44 ? ',' : '.'
    }
    w.terrain.push(row)
  }
  // Fill isolated clearings so enemies can never spawn in an inaccessible pocket.
  const visited = new Set([key(camp(0))]), q = [camp(0)]
  for (const p of q) for (const a of neighbours(w,p)) {
    if(!visited.has(key(a))) {visited.add(key(a));q.push(a)}
  }
  w.terrain=w.terrain.map((row,y)=>[...row].map((v,x)=>open(w,{x,y})&&!visited.has(y*W+x)?'#':v).join(''))
}
function hero(id:number,name:string,race:number,affinity:number,owned=true):Hero {
  return {id,name,race,faction:race,affinity,owned,mode:owned?'active':'auto',...camp(race),
    level:1,xp:0,kills:0,points:0,power:0,guard:0,hp:100,move:0,cooldown:0,burst:0,
    trial:0,wins:0,falls:0,face:race?-1:1}
}
function spawn(w:World,b:Beast,first=false) {
  let p:XY
  if(first && b.id<4) p=[{x:9,y:10},{x:25,y:10},{x:5,y:6},{x:29,y:14}][b.id]
  else {
    let tries=0
    do {
      p={x:1+random(w,W-2),y:1+random(w,H-2)}
      if(++tries>100){ b.spawn=w.tick+10;return }
    } while(!open(w,p) || dist(p,camp(0))<3 || dist(p,camp(1))<3 ||
      w.heroes.some(h=>h.mode!=='dormant' && dist(p,h)<3) || w.beasts.some(a=>a!==b && !a.spawn && dist(p,a)<2))
  }
  const kind=first && b.id<4?0:random(w,beasts.length)
  Object.assign(b,p,{kind,hp:beasts[kind].hp,move:w.tick+10+random(w,20),strike:0,spawn:0,rooted:0,chilled:0,burned:0,source:0})
}
export function createWorld(seed:number,name:string,race:number,affinity:number):World {
  if(!validName(name)||!factions[race]||!elements[affinity]) throw Error('Check the character details.')
  const w:World = {v:1,pack:base.id+'@'+base.version,seed:seed>>>0,rng:seed>>>0,tick:0,terrain:[],
    heroes:[hero(1,name,race,affinity),hero(2,name.toLowerCase()==='liora'?'Aster':'Liora',0,1,false),hero(3,name.toLowerCase()==='vex'?'Nox':'Vex',1,2,false)],
    beasts:[],crowns:[0,0],news:[],bolts:[],patches:[]}
  makeTerrain(w)
  Object.assign(w.heroes[1],{x:11,y:5})
  Object.assign(w.heroes[2],{x:23,y:15})
  for(let i=0;i<16;i++){const b={id:i} as Beast; spawn(w,b,true);w.beasts.push(b)}
  announce(w,name+' entered the Vale. Both crowns are unclaimed.')
  return w
}
export function switchHero(w:World, choice:{id:number}|{name:string,race:number,affinity:number}, leave:'auto'|'dormant') {
  const old=player(w)
  if(leave!=='auto'&&leave!=='dormant') return false
  let next:Hero
  if('id' in choice) {
    const found=w.heroes.find(h=>h.id===choice.id && h.owned && h!==old)
    if(!found) return false
    next=found
  } else {
    const {name,race,affinity}=choice
    if(!validName(name)||!factions[race]||!elements[affinity]||w.heroes.length>=MAX+2||
      w.heroes.some(h=>h.name.toLowerCase()===name.toLowerCase())) return false
    next=hero(w.heroes.length+1,name,race,affinity)
    w.heroes.push(next)
  }
  old.mode=leave
  if(leave==='dormant') {
    // Revoke pending damage and rewards along with the controller.
    w.bolts=w.bolts.filter(b=>b.owner!==old.id)
    w.patches=w.patches.filter(p=>p.owner!==old.id)
    for(const b of w.beasts) if(b.source===old.id){b.burned=0;b.source=0}
    if(w.crowns[old.faction]===old.id) {
      w.crowns[old.faction]=0
      announce(w,old.name+' relinquished the '+factions[old.faction].title+' title.')
    }
  }
  next.mode='active'
  announce(w,old.name+(leave==='auto'?' now roams freely. ':' rests in safety. ')+next.name+' takes the lead.')
  return true
}
export function upgrade(h:Hero,skill:'power'|'guard') {
  if(h.mode==='dormant'||h.points<1||skill==='power'&&h.power>=4||!['power','guard'].includes(skill)) return false
  h.points--;h[skill]++
  if(skill==='guard')h.hp+=20
  return true
}
export function trial(w:World,h:Hero) {
  if(!w.heroes.includes(h)||!ready(w,h)||w.crowns[h.faction]===h.id) return ''
  const rival=w.heroes.find(a=>a.id===w.crowns[h.faction])
  const score=(a:Hero)=> 3*Math.min(10,a.level)+2*Math.min(10,a.guard+a.power)+random(w,20)
  const won=!rival||score(h)>score(rival)
  const title=factions[h.faction].title
  h.trial=w.tick+300
  if(won){
    w.crowns[h.faction]=h.id
    h.wins++
    if(rival)rival.trial=w.tick+300
  }
  const msg=won ? h.name+(rival?' defeated '+rival.name+' and took ':' claimed ')+'the '+title+' title!' :
    rival!.name+' defended the '+title+' title against '+h.name+'.'
  announce(w,msg)
  return msg
}
function neighbours(w:World,p:XY){
  return [{x:p.x+1,y:p.y},{x:p.x-1,y:p.y},{x:p.x,y:p.y+1},{x:p.x,y:p.y-1}].filter(a=>open(w,a))
}
export function nextStep(w:World,start:XY,end:XY):XY|undefined {
  if(!open(w,end)||!open(w,start)||dist(start,end)===0)return
  const seen=new Uint8Array(W*H)
  const q:{p:XY,first?:XY}[]=[{p:start}]
  seen[key(start)]=1
  for(const {p,first} of q)for(const a of neighbours(w,p)){
    if(seen[key(a)])continue
    if(key(a)===key(end))return first||a
    seen[key(a)]=1
    q.push({p:a,first:first||a})
  }
}
// Projectiles travel one tile per tick along an integer line. Trees and rocks block sight.
function line(w:World,a:XY,b:XY) {
  const steps=dist(a,b),path:XY[]=[]
  for(let i=1;i<=steps;i++){
    const p={x:Math.round(a.x+(b.x-a.x)*i/steps),y:Math.round(a.y+(b.y-a.y)*i/steps)}
    if('#O'.includes(tile(w,p)))return []
    path.push(p)
  }
  return steps?path:[{x:a.x,y:a.y}]
}
function candidates(w:World,h:Hero) {
  return w.beasts.filter(b=>!b.spawn).sort((a,b)=>dist(a,h)-dist(b,h))
}
function brain(w:World,h:Hero):Action {
  if(h.points)upgrade(h,h.power<4&&h.power<=h.guard?'power':'guard')
  if(ready(w,h) && w.tick%50===h.id)trial(w,h)
  if(w.tick%24!==h.id%24)return {}
  if(h.hp<maxHP(h)*.32||atCamp(h)&&h.hp<maxHP(h)*.85)return {goal:camp(h.faction),attack:true}
  const enemies=candidates(w,h)
  return {prey:enemies[0]?.id,attack:true,burst:enemies.filter(b=>dist(h,b)<=3).length>=2}
}
function move(p:XY,target:XY){p.x=target.x;p.y=target.y}
function execute(w:World,h:Hero,a:Action,fx:Effect[]) {
  const npc=h.mode==='auto'
  if(atCamp(h)&&w.tick%5===0)h.hp=Math.min(maxHP(h),h.hp+10)
  const prey=a.prey===undefined?undefined:w.beasts.find(b=>b.id===a.prey&&!b.spawn)
  if(h.move<=w.tick){
    let step:XY|undefined
    if(a.dx||a.dy){
      const dx=a.dx||0,dy=a.dy||0
      const p={x:h.x+dx,y:h.y+dy}
      if(Number.isInteger(dx)&&Number.isInteger(dy)&&Math.abs(dx)+Math.abs(dy)===1&&open(w,p))step=p
    }else if(prey && (dist(h,prey)>5||!line(w,h,prey).length))step=nextStep(w,h,prey)
    else if(a.goal)step=nextStep(w,h,a.goal)
    if(step){
      h.face=Math.sign(step.x-h.x)||h.face
      move(h,step)
      h.move=w.tick+2
    }
  }
  if(a.burst&&h.burst<=w.tick){
    h.burst=w.tick+60
    fx.push({x:h.x,y:h.y,label:'',kind:'burst',tint:elements[h.affinity].color})
    for(const b of candidates(w,h))if(dist(h,b)<=3 && line(w,h,b).length)impact(w,b,h,fx,true)
  }
  if((a.attack||prey)&&h.cooldown<=w.tick){
    const b=prey&&!prey.spawn?prey:candidates(w,h).find(b=>dist(h,b)<=6&&line(w,h,b).length)
    if(b&&dist(h,b)<=6) {
      const path=line(w,h,b)
      if(path.length){
        w.bolts.push({path,owner:h.id,target:b.id})
        h.cooldown=w.tick+6
        h.face=Math.sign(b.x-h.x)||h.face
        if(!npc)fx.push({x:h.x,y:h.y,label:'',kind:'cast',tint:elements[h.affinity].color})
      }
    }
  }
}
function damage(w:World,b:Beast,h:Hero,n:number,fx:Effect[]){
  if(b.spawn||h.mode==='dormant')return
  b.hp-=n
  fx.push({x:b.x,y:b.y,label:'−'+n,tint:elements[h.affinity].color,kind:'hit'})
  if(b.hp>0)return
  b.hp=0;b.spawn=w.tick+34
  const xp=beasts[b.kind].xp
  h.kills++;h.xp+=xp
  fx.push({x:h.x,y:h.y,label:'+'+xp+' XP',tint:'#ffe093',kind:'xp'})
  if(h.xp>=needed(h)) {
    h.xp-=needed(h)
    h.level++;h.points++;h.hp=maxHP(h)
    announce(w,h.name+' reached level '+h.level+(h.level===3?' and can claim a crown!':'.'))
    fx.push({x:h.x,y:h.y,label:'Level '+h.level+'!',tint:'#fff1a5',kind:'level'})
  }
}
function impact(w:World,b:Beast,h:Hero,fx:Effect[],burst=false){
  const effect=elements[h.affinity].reaction
  if(effect==='burn'){
    b.burned=w.tick+20;b.source=h.id
    if(tile(w,b)===',' && !w.patches.some(p=>key(p)===key(b)))
      w.patches.push({x:b.x,y:b.y,end:w.tick+35,owner:h.id})
  }else if(effect==='chill'){
    if(b.burned>w.tick)fx.push({x:b.x,y:b.y,label:'Steam',kind:'mist',tint:'#e3f5ff'})
    b.chilled=w.tick+30;b.burned=0
    w.patches=w.patches.filter(p=>dist(p,b)>1)
  }else if(effect==='root')b.rooted=w.tick+16
  else if(effect==='push'){
    const p={x:b.x+Math.sign(b.x-h.x),y:b.y+Math.sign(b.y-h.y)}
    if(open(w,p))move(b,p)
  }
  const bonus=h.race===0 && dist(h,b)>=4 || h.race===1 && dist(h,b)<=2
  damage(w,b,h,(burst?20:12)+Math.min(12,h.power*3)+(bonus?3:0),fx)
}
function monster(w:World,b:Beast,fx:Effect[]) {
  if(b.spawn){if(w.tick>=b.spawn)spawn(w,b);return}
  if(w.tick%5===0) {
    const patch=w.patches.find(p=>key(p)===key(b))
    const owner=patch?.owner || (b.burned>w.tick?b.source:0)
    if(owner)damage(w,b,w.heroes[owner-1],3,fx)
    if(b.spawn)return
  }
  if(b.move>w.tick&&b.strike>w.tick)return
  const victim=w.heroes.filter(h=>h.mode!=='dormant'&&!atCamp(h)&&dist(h,b)<=6)
    .sort((a,c)=>dist(b,a)-dist(b,c))[0]
  if(victim && dist(victim,b)<=1) {
    if(w.tick<b.strike)return
    const n=beasts[b.kind].damage+Math.min(8,Math.floor(victim.level/2))
    victim.hp-=n
    b.strike=w.tick+11
    fx.push({x:victim.x,y:victim.y,label:'−'+n,kind:'wound',tint:'#ff8372'})
    if(victim.hp<=0) {
      victim.falls++;victim.hp=maxHP(victim)
      move(victim,camp(victim.faction))
      announce(w,victim.name+' fell in battle and recovered at camp.')
    }
    return
  }
  if(b.move>w.tick||b.rooted>w.tick)return
  b.move=w.tick+beasts[b.kind].speed*(b.chilled>w.tick?2:1)
  const options=neighbours(w,b)
  const step=victim?nextStep(w,b,victim):options[random(w,options.length)]
  if(step&&dist(step,camp(0))>1&&dist(step,camp(1))>1 &&
     !w.beasts.some(a=>a!==b&&!a.spawn&&key(a)===key(step)))move(b,step)
}
export function tick(w:World,input:Action={}):Effect[] {
  w.tick++
  const fx:Effect[]=[]
  w.patches=w.patches.filter(p=>p.end>w.tick)
  for(const h of w.heroes)if(h.mode!=='dormant')execute(w,h,h.mode==='auto'?brain(w,h):input,fx)
  w.bolts=w.bolts.filter(bolt=>{
    const h=w.heroes[bolt.owner-1],p=bolt.path.shift()!
    const target=w.beasts[bolt.target]
    const b=w.beasts.find(b=>!b.spawn&&key(p)===key(b)) ||
      (!bolt.path.length && !target.spawn && dist(target,p)<=1?target:undefined)
    fx.push({...p,kind:'bolt',tint:elements[h.affinity].color,label:''})
    if(b)impact(w,b,h,fx)
    return !b && bolt.path.length>0
  })
  for(const b of w.beasts)monster(w,b,fx)
  return fx
}
