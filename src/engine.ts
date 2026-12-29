// One deterministic 100 ms tick. Positions belong to exactly one local grid.
import {bindSoul,denyLegacy,study,replenish} from './runes.ts' // @basin
import {forget,frost,racial as fieldOrigin} from './weave.ts' // @basin
import {fieldStep,quiet,workshop} from './runefield.ts' // @basin
import {practice} from './runebot.ts' // @basin
import {steer} from './steering.ts' // @basin
import {roam,returnSite} from './patrol.ts' // @basin
import { data, BASE, VALE, spec, species, camp, gates, dist, live, occupant, quarry, reader, ground, reachable, landing, fixedLanding, inside, tile, open, clear, nextStep, neighbours, flood, validatePack, ensure } from './regions.ts'
import { factionsIn, elementsIn, affinityOf, bossOf, creature, equipped, pinned, clearLair } from './extensions.ts'
import { freshBuild, skillVersion, learn, put, trainingGoal, lookup, available, reach, offensive, bonus, incoming, cast, tactic } from './skills.ts'
import { willing, dayAt, restPolitics, initialize, newSite, newMember, record, daily, DAY, service, treaty, friction, reconcile, contests, finish } from './civ.ts'
import type { Civ } from './civ.ts'
import { inscribe } from './fields.ts'
import type { Field } from './fields.ts'
import type { Build } from './skills.ts'
import type { Addon } from './extensions.ts'
import { newLife, aim, sharedHunt, beginReign, endReign, battle } from './history.ts'
import type { Life } from './history.ts'
import { plan, arrive } from './exploration.ts'
import type { Exploration } from './exploration.ts'
import { challenge, fight, duelFor } from './arena.ts'
import type { Duel } from './arena.ts'
import type {Notes} from './discovery.ts'
import type {Trip} from './expeditions.ts'
import type { XY, RegionMap, Pack } from './regions.ts'

import {homeWorkshop,reinforce} from './reinforcement.ts'
export const HZ=10
export const MAX=8
const {factions,elements}=data
export type Mode='active'|'auto'|'dormant'
export type Hero=XY & {
  id:number, name:string, race:number, faction:number, affinity:number, mode:Mode, owned:boolean,
  level:number, xp:number, kills:number, points:number, power:number, guard:number, hp:number,
  move:number, cooldown:number, burst:number, trial:number, wins:number, falls:number, face:number,
  notes?:Notes,trip?:Trip,build:Build,homeCamp:number,skill:string,life:Life,regionId:string, exploration:Exploration, persona:string, journey:string, nextTrip:number, visits:number,
  mastery:number, path:string, ore:number, gold:number, potions:number, reinforcement:number, renown:number,
  contract:null|{place:string,progress:number}, memories:string[]
}
export type Beast=XY & {boss?:string,assist?:{id:number,until:number},id:number,kind:number,hp:number,move:number,strike:number,spawn:number,rooted:number,chilled:number,burned:number,source:number}
export type Region=RegionMap & {
  ranges?:number[], // @basin
  roadblocks?:string[],
  seed:number,rng:number,clock:number,fields:Field[],beasts:Beast[],
  bolts:{path:XY[],owner:number,target:number,origin:XY}[],patches:(XY & {end:number,owner:number})[],
  influence:number[],controller:number
}
export type World={
  v:4,civ:Civ,skillVersion:number,worldId:string,pack:string,seed:number,tick:number,regions:Region[],heroes:Hero[],
  addons:Addon[],content:string[],duels:Duel[],crowns:number[],news:{time:number,msg:string}[],pactUntil:number
}
export type Action={slot?:number,dx?:number,dy?:number,attack?:boolean,burst?:boolean,goal?:XY,prey?:number,travel?:string}
export type Effect=XY & {label:string,tint:string,kind:string}
export const player=(w:World)=>w.heroes.find(h=>h.mode==='active')!
export const region=(w:World,h=player(w))=>w.regions.find(r=>r.id===h.regionId)!
export const maxHP=(h:Hero)=>90+10*h.level+h.guard*20+(h.path==='ward'?35:0)
export const needed=(h:Hero)=>32+12*h.level
export const day=(w:World)=>dayAt(w.tick)
export const ready=(w:World,h:Hero)=>h.mode!=='dormant'&&h.level>=3&&h.trial<=w.tick
export const atCamp=homeWorkshop
export const validName=(s:string)=>typeof s==='string'&&/^[\p{L}\p{N}][\p{L}\p{N} '\-]{0,15}$/u.test(s)&&s===s.trim()
export const announce=(w:World,msg:string)=>{
  w.news.unshift({time:w.tick,msg})
  if(w.news.length>80)w.news.pop()
}
export function remember(h:Hero,msg:string){
  h.memories.unshift(msg)
  if(h.memories.length>6)h.memories.pop()
}
function random(r:Region,n:number){
  r.rng=(Math.imul(1664525,r.rng)+1013904223)>>>0
  return Math.floor(r.rng/4294967296*n)
}
export function initRegion(seed:number,pack:Pack|null):Region{
  const d=pack?.region??data.region
  return {id:d.id,pack,width:d.width,height:d.height,seed,rng:seed,clock:0,
    terrain:pack?[...pack.region.layout]:[],beasts:[],fields:[],bolts:[],patches:[],influence:factions.map(()=>0),controller:-1}
}
// The original generator stays pinned to the base content. Installed regions carry their own layouts.
function makeVale(r:Region){
  const {width,height}=r
  const midX=Math.floor(width/2),midY=Math.floor(height/2),a=camp(r,0),b=camp(r,1)
  for(let y=0;y<height;y++){
    const river=midX+Math.round(1.65*Math.sin(y*.49))
    let row=''
    for(let x=0;x<width;x++){
      const n=random(r,100)
      const crossing=[midY-5,midY,midY+5].includes(y)
      const lane=(crossing&&x>=a.x&&x<=b.x)||((x===a.x||x===b.x)&&Math.abs(y-midY)<=5)
      const near=dist({x,y},a)<=3||dist({x,y},b)<=3
      row+=(!x||!y||x===width-1||y===height-1)?'#':
        Math.abs(x-river)<=(y%6===2?1:0)||x===river+1?(crossing?'=':'~'):
        lane?':':near?'.':n<10?'#':n<14?'O':n<44?',':'.'
    }
    r.terrain.push(row)
  }
  const {seen}=flood(r,a)
  r.terrain=r.terrain.map((row,y)=>[...row].map((v,x)=>open(r,{x,y})&&!seen[y*width+x]?'#':v).join(''))
}
export function legacyFields(id:number){
  return {skill:'',regionId:VALE,exploration:{recent:[VALE],target:'',stays:[{id:VALE,at:0}]},persona:id===2?'Warden':id===3?'Hunter':'Explorer',journey:'',nextTrip:150+id*30,visits:0,
    mastery:0,path:'',ore:0,gold:0,potions:0,reinforcement:0,renown:0,contract:null,memories:[] as string[]}
}
function hero(home:Region,id:number,name:string,race:number,affinity:number,owned=true):Hero {
  if(ground(home))ensure(landing(home,camp(home,race)))
  const initial=legacyFields(id)
  return {id,name,race,homeCamp:race,faction:race,affinity,owned,mode:owned?'active':'auto',...camp(home,race),
    level:1,xp:0,kills:0,points:0,power:0,guard:0,hp:100,move:0,cooldown:0,burst:0,
    trial:0,wins:0,falls:0,face:race?-1:1,...initial,build:freshBuild(),life:newLife(initial.persona)}
}
function spawn(w:World,r:Region,b:Beast,first=false){
  const d=spec(r),a=camp(r,0),z=camp(r,1)
  if(b.boss){
    const boss=bossOf(w,b)
    ensure(fixedLanding(r,boss))
    if(!clearLair(w,r,boss))return // Fully crowded. Keep the original deadline due.
    Object.assign(b,{x:boss.x,y:boss.y,hp:boss.hp,move:r.clock+15,strike:0,spawn:0,rooted:0,chilled:0,burned:0,source:0})
    return
  }
  let p:XY|undefined
  if(first&&!r.pack&&b.id<4)p=[{x:a.x+4,y:a.y},{x:z.x-4,y:z.y},{x:a.x,y:a.y-4},{x:z.x,y:z.y+4}][b.id]
  const index=ground(r)
  const free=(v:XY,gap:number)=>landing(r,v)&&!index?.reserved?.has(v.y*r.width+v.x)&&
    d.camps.every(c=>dist(v,c)>=3)&&
    (!r.pack||dist(v,r.pack.link.entry)>=2)&&
    !w.heroes.some(h=>h.regionId===r.id&&h.mode!=='dormant'&&dist(v,h)<gap)&&
    !occupant(r,v,b,gap>1?1:0)
  if(index&&p&&!free(p,1))p=undefined
  if(!first&&r.ranges)p=returnSite(r,b,free,w.heroes) // @basin
  else // @basin
  for(let n=0;!p&&n<100;n++){
    const v={x:1+random(r,r.width-2),y:1+random(r,r.height-2)}
    if(free(v,3))p=v
  }
  if(!p&&first)for(let j=0;!p&&j<(index?index.reserve.length:r.width*r.height);j++){
    const i=index?index.reserve[j]:j
    const v={x:i%r.width,y:Math.floor(i/r.width)}
    if(free(v,1))p=v
  }
  if(!p){ensure(!first,'No room for creatures.');b.spawn=r.clock+10;return}
  const type=first&&!r.pack&&b.id<4?0:random(r,d.pool.length)
  const kind=[...data.beasts,...d.species].findIndex(a=>a.id===d.pool[type])
  Object.assign(b,p,{kind,hp:species(r,kind).hp,move:r.clock+10+random(r,20),strike:0,spawn:0,rooted:0,chilled:0,burned:0,source:0})
}
export function populate(w:World,r:Region){
  for(let id=0;id<spec(r).capacity;id++){
    const b={id} as Beast
    spawn(w,r,b,true)
    r.beasts.push(b)
  }
}
export function createWorld(seed:number,name:string,race:number,affinity:number,worldId='world-'+(seed>>>0)):World{
  ensure(validName(name)&&factions[race]&&elements[affinity],'Check the character details.')
  const home=initRegion(seed>>>0,null)
  makeVale(home)
  const w:World={v:4,civ:null as unknown as Civ,skillVersion,worldId,pack:BASE,seed:seed>>>0,tick:0,regions:[home],addons:[],content:[BASE],pactUntil:0,duels:[],
    heroes:[hero(home,1,name,race,affinity),hero(home,2,name.toLowerCase()==='liora'?'Aster':'Liora',0,1,false),hero(home,3,name.toLowerCase()==='vex'?'Nox':'Vex',1,2,false)],
    crowns:factions.map(()=>0),news:[]}
  Object.assign(w.heroes[1],{x:11,y:5})
  Object.assign(w.heroes[2],{x:23,y:15})
  initialize(w)
  populate(w,home)
  announce(w,name+' entered the Vale. Both crowns are unclaimed.')
  return w
}
export function install(w:World,pack:Pack){
  validatePack(w.regions,pack)
  ensure(!w.addons.some(a=>a.id===pack.id||a.bosses.some(b=>b.region===pack.link.from&&dist(pack.link.exit,b)<=1)),'Occupied gate or pack ID.')
  let seed=w.seed
  for(const ch of pack.region.id)seed=(Math.imul(seed,31)+ch.charCodeAt(0))>>>0
  const r=initRegion(seed,structuredClone(pack))
  r.influence=w.crowns.map(()=>0)
  populate(w,r)
  w.regions.push(r)
  w.civ.sites.push(newSite(w.crowns.length))
  w.content=pinned(w)
  announce(w,spec(r).name+' joined the world.')
  return r
}
function commission(w:World,f:number){
  const home=w.regions[0],id=w.heroes.length+1
  if(id>MAX+4)return 0
  const bits=Math.imul(w.seed+id*137+f,0x9e3779b1)>>>0
  const race=bits>>>31,affinity=(bits>>>20)%elements.length
  const persona=['Hunter','Explorer','Warden'][(bits>>>9)%3]
  const start=camp(home,race)
  const tile=[...neighbours(home,start),start].find(p=>landing(home,p)&&
    !w.heroes.some(h=>h.regionId===home.id&&!dist(h,p))&&!occupant(home,p))
  if(!tile)return 0
  const root=['Ari','Tala','Corin','Bryn','Yara','Juno','Neri','Riven'][bits%8]
  let name=root
  for(let i=2;w.heroes.some(h=>h.name.toLowerCase()===name.toLowerCase());i++)name=root+' '+i
  const captain=hero(home,id,name,race,affinity,false)
  Object.assign(captain,{faction:f,x:tile.x,y:tile.y,persona,life:newLife(persona),nextTrip:w.tick+300})
  if(w.progression)bindSoul(captain) // @basin
  captain.exploration.stays[0].at=w.tick
  w.heroes.push(captain);w.civ.members.push(newMember(f,w.tick))
  return id
}
function pledge(w:World,h:Hero,f:number,why:string,actor:number){
  if(f<0||f>=w.crowns.length||f===h.faction||w.crowns.includes(h.id)||duelFor(w,h)||h.mode==='dormant')return false
  const old=h.faction,m=w.civ.members[h.id-1]
  if(m.changed>=0&&Math.floor(m.changed/DAY)===Math.floor(w.tick/DAY))return false
  friction(w,old,f)
  h.faction=f
  Object.assign(m,{changed:w.tick,since:w.tick,bout:-1,loyal:55,days:0,anger:0})
  remember(h,'Joined '+factionsIn(w)[f].name+' on day '+day(w))
  h.life.goal=aim(w,h)
  record(w,why==='safety'?'defect':'join',f,why,actor,h.id,-1,old)
  return true
}
export function switchHero(w:World,choice:{id:number}|{name:string,race:number,affinity:number},leave:'auto'|'dormant'){
  const old=player(w)
  if(duelFor(w,old))return false
  if(leave!=='auto'&&leave!=='dormant')return false
  let next:Hero
  if('id' in choice){
    const found=w.heroes.find(h=>h.id===choice.id&&h.owned&&h!==old)
    if(!found||duelFor(w,found))return false
    next=found
  }else{
    const {name,race,affinity}=choice
    if(!validName(name)||!factions[race]||!elements[affinity]||w.heroes.filter(h=>h.owned).length>=MAX||w.heroes.some(h=>h.name.toLowerCase()===name.toLowerCase()))return false
    next=hero(w.regions[0],w.heroes.length+1,name,race,affinity)
    if(w.progression)bindSoul(next) // @basin
    w.heroes.push(next)
    w.civ.members.push(newMember(-1,w.tick))
  }
  if(next.trip)ground(region(w,next))?.cancelTrip?.(w,next,'reclaimed')
  if(old.trip)ground(region(w,old))?.cancelTrip?.(w,old,leave)
  old.mode=leave
  if(leave==='dormant'){
    if(w.progression)forget(w,old) // @basin
    restPolitics(w,old.id)
    for(const r of w.regions){
      r.bolts=r.bolts.filter(b=>b.owner!==old.id)
      r.fields=r.fields.filter(f=>f.owner!==old.id)
      r.patches=r.patches.filter(p=>p.owner!==old.id)
      for(const b of r.beasts){
        if(b.source===old.id){b.burned=0;b.source=0}
        if(b.assist?.id===old.id)delete b.assist
      }
    }
    if(w.crowns[old.faction]===old.id){
      record(w,'vacate',old.faction,'rest',old.id)
      endReign(w,old)
      w.crowns[old.faction]=0
      announce(w,old.name+' relinquished the '+factionsIn(w)[old.faction].title+' title.')
    }
  }
  w.civ.members[next.id-1].days=0
  next.mode='active'
  reconcile(w,new Map())
  announce(w,old.name+(leave==='auto'?' now roams freely. ':' rests in safety. ')+next.name+' takes the lead.')
  return true
}
export function upgrade(h:Hero,skill:'power'|'guard'){
  if(h.mode==='dormant'||h.points<1||skill==='power'&&h.power>=4||!['power','guard'].includes(skill))return false
  h.points--;h[skill]++
  if(skill==='guard')h.hp+=20
  return true
}
export function trial(w:World,h:Hero) {
  if(!w.heroes.includes(h)||!ready(w,h)||w.crowns[h.faction]===h.id||w.duels.some(d=>d.faction===h.faction))return ''
  w.civ.members[h.id-1].bid=true
  const rival=w.heroes.find(a=>a.id===w.crowns[h.faction])
  const title=factionsIn(w)[h.faction].title
  if(rival){
    if(w.progression){forget(w,h);forget(w,rival)} // @basin
    w.duels.push(challenge(h,rival))
    if(w.progression)w.duels.at(-1).residue=[] // @basin
    const msg=h.name+' challenges '+rival.name+' for the '+title+' title!'
    announce(w,msg)
    return msg
  }
  w.crowns[h.faction]=h.id
  h.trial=w.tick+300;h.wins++;beginReign(w,h)
  record(w,'crown',h.faction,'vacancy',h.id)
  const msg=h.name+' claimed the '+title+' title!'
  remember(h,msg);announce(w,msg)
  return msg
}
function settle(w:World,d:Duel,id:number,humanControlled:boolean){
  const victor=w.heroes[id-1],loser=w.heroes[d.fighters.find(f=>f.id!==id)!.id-1]
  const defended=w.crowns[d.faction]===id
  if(!defended)victor.wins++
  w.crowns[d.faction]=id
  battle(w,victor,loser,defended)
  for(const h of [victor,loser])Object.assign(w.civ.members[h.id-1],{bout:w.tick,bid:true})
  w.civ.members[loser.id-1].beaten=1
  const q=w.civ.crises.find(q=>q.f===d.faction)
  if(q?.phase==='trial')finish(w,d.faction,defended?'repel':'revolt','trial')
  else if(q&&!defended)finish(w,d.faction,'standdown','succession')
  record(w,defended?'defend':'succession',d.faction,'trial',id,loser.id)
  victor.trial=w.tick+(humanControlled?900:300)
  loser.trial=w.tick+300
  const msg=victor.name+' defeated '+loser.name+' and '+(defended?'kept':'took')+' the '+factionsIn(w)[d.faction].title+' title.'
  remember(victor,msg);remember(loser,msg);announce(w,msg)
}
export function command(w:World,h:Hero,cmd:string){
  if(h.mode==='dormant'||!w.heroes.includes(h)||duelFor(w,h))return false
  if(denyLegacy(w,h,cmd))return study(h,cmd) // @basin
  if(cmd.startsWith('learn:'))return learn(w,h,cmd.slice(6))
  if(/^slot:[0-3]:/.test(cmd))return put(w,h,Number(cmd[5]),cmd.slice(7))
  if(cmd==='trial')return !!trial(w,h)
  if(cmd==='guard'||cmd==='power')return upgrade(h,cmd)
  const r=region(w,h)
  if(cmd.startsWith('pledge-')){
    const i=factionsIn(w).findIndex(f=>f.id===cmd.slice(7))
    return pledge(w,h,i,'pledge',h.id)
  }else if(cmd.startsWith('attune-')){
    const i=elementsIn(w).findIndex(e=>e.id===cmd.slice(7))
    if(i<0||i===h.affinity||w.regions.some(a=>a.bolts.some(b=>b.owner===h.id)))return false
    h.affinity=i
  }else if(cmd.startsWith('equip-')){
    const id=cmd.slice(6)
    if(id&&!w.addons.some(p=>p.skills.some(s=>s.id===id&&s.level<=h.level)))return false
    h.skill=id
  }else if(cmd==='ward'||cmd==='fury'){
    if(h.path||h.mastery<12||h.level<3)return false
    h.path=cmd
    if(cmd==='ward')h.hp+=35
    remember(h,'Chose the '+cmd+' path on day '+day(w))
  }else if(cmd==='drink'){
    if(!h.potions||h.hp===maxHP(h))return false
    h.potions--;h.hp=Math.min(maxHP(h),h.hp+60)
  }else if(cmd==='contract'){
    if(h.contract)return false
    h.contract={place:r.id,progress:0}
  }else if(cmd==='abandon'){
    if(!h.contract)return false
    h.contract=null
  }else if(cmd==='pact'){
    if(w.pactUntil>w.tick||w.crowns[h.faction]!==h.id||h.renown<2)return false
    h.renown-=2;w.pactUntil=w.tick+600
    for(const p of w.civ.pairs)if(p.war)p.end+=600
    record(w,'pact',h.faction,'protection',h.id)
    announce(w,h.name+' secured a day of peace. Territory is protected.')
  }else if(cmd==='forge')return reinforce(w,h,h.reinforcement)
  else if(/^forge:[0-2]$/.test(cmd))return reinforce(w,h,Number(cmd[6]))
  else if(!atCamp(r,h))return false
  else if(cmd==='sell'&&h.ore){h.ore--;h.gold+=4}
  else if(cmd==='buy'&&h.gold>=6&&h.potions<5){h.gold-=6;h.potions++}
  else return false
  return true
}
function reward(w:World,r:Region,h:Hero){
  h.gold+=r.controller===h.faction?3:2
  if(h.kills%2===0)h.ore++
  if(h.contract?.place===r.id&&++h.contract.progress===3){
    h.contract=null;h.gold+=12;h.renown++
    const msg=h.name+' completed a hunt in '+spec(r).name+'.'
    remember(h,msg);announce(w,msg)
  }
  const site=w.regions.indexOf(r)
  if(!service(w,h,site))return
  const ally=h.faction
  r.influence[ally]=Math.min(10,r.influence[ally]+1)
  for(let j=0;j<r.influence.length;j++)if(j!==ally&&(!w.civ.pairs.length||!treaty(w,ally,j)))r.influence[j]=Math.max(0,r.influence[j]-1)
  if(!w.civ.sites[site].tier&&r.influence[ally]>=6&&r.controller!==ally){
    r.controller=ally
    announce(w,factionsIn(w)[ally].name+' forces now hold '+spec(r).name+'.')
  }
}
// Projectiles travel one tile per tick along an integer line. Trees and rocks block sight.
function line(r:Region,a:XY,b:XY) {
  const steps=dist(a,b),path:XY[]=[]
  if(steps>6||!inside(r,a)||!inside(r,b))return []
  for(let i=1;i<=steps;i++){
    const p={x:Math.round(a.x+(b.x-a.x)*i/steps),y:Math.round(a.y+(b.y-a.y)*i/steps)}
    if(!clear(r,p))return []
    path.push(p)
  }
  return steps?path:[{x:a.x,y:a.y}]
}
// Paths, marks and patches retain their own order and local-clock expiry.
function atPoint<T extends XY>(r:Region,p:XY,list:T[]){
  if(list.length&&inside(r,p))return list.find(q=>q.x===p.x&&q.y===p.y)
}
function candidates(r:Region,h:Hero,radius?:number){
  return live(r,radius===undefined?undefined:h,radius).sort((a,b)=>dist(a,h)-dist(b,h))
}
// Choose one rank and pay through the same commands as a player. A failed
// purchase reserves the points for the next level instead of spending them twice.
function develop(w:World,h:Hero){
  if(w.progression){const points=h.points;practice(w,h,command,remember);if(points!==h.points)return} // @basin
  const n=trainingGoal(w,h)
  if(!n){
    const guard=h.persona==='Warden'
    command(w,h,h.power<4&&(h.persona==='Hunter'||h.power+(guard?1:0)<=h.guard)?'power':'guard')
    return
  }
  if(!command(w,h,'learn:'+n.id)||h.build.slots.includes(n.id))return
  const slots=h.build.slots,expansion=!n.id.startsWith(data.id+':')
  if(n.kind==='passive'){
    if(!slots[3]||expansion)command(w,h,'slot:3:'+n.id)
    return
  }
  let i=slots.slice(0,3).indexOf('')
  if(i===-1&&expansion){
    // A new variant can take the place of the same effect in a full loadout.
    i=slots.findIndex(id=>lookup(w,id)?.effect===n.effect)
    if(i===-1)i=2
  }
  if(i>=0)command(w,h,'slot:'+i+':'+n.id)
}
function brain(w:World,r:Region,h:Hero):Action{
  h.life.goal=aim(w,h)
  const guardian=h.persona==='Warden'
  if(!h.path&&h.mastery>=12)command(w,h,guardian?'ward':'fury')
  if(h.points)develop(w,h)
  if(w.progression&&!h.points&&r.clock%24===h.id)practice(w,h,command,remember) // @basin
  if(!w.progression) // @basin
  if(r.clock%24===h.id&&h.build.slots.includes('')){
    for(const id of Object.keys(h.build.ranks)){
      if(h.build.slots.includes(id))continue
      const i=lookup(w,id)!.kind==='passive'?3:h.build.slots.indexOf('')
      if(i>=0&&i<4&&!h.build.slots[i])command(w,h,'slot:'+i+':'+id)
    }
  }
  if(!h.contract)command(w,h,'contract')
  if(h.potions&&h.hp<maxHP(h)/2)command(w,h,'drink')
  if(atCamp(r,h)){
    const priorRank=h.reinforcement // @basin
    if(!command(w,h,'forge')&&!h.potions)command(w,h,'buy')
    if(w.progression&&h.reinforcement>priorRank)remember(h,'Spent 3 ore at camp. Reinforcement '+h.reinforcement+'/3.') // @basin
  }
  const ruler=w.heroes[w.crowns[h.faction]-1]
  if(ready(w,h)&&r.clock%50===h.id&&(!ruler||willing(w,h,ruler)))trial(w,h)
  if(duelFor(w,h))return {}
  const travel=ground(r)?.navigate?.(w,r,h)
  if(travel)return travel
  if(w.tick>=h.nextTrip&&!h.journey&&w.regions.length>1)plan(w,h)
  if(h.journey)return {travel:h.journey,attack:true}
  const goal=ground(r)?.objective
  if(goal&&reachable(r,goal,h)){
    if(dist(h,goal))return {goal,attack:true}
    h.nextTrip=w.tick+1
  }
  if(w.progression){ // @basin
    const step=workshop(w,r,h,h.hp/maxHP(h)) // @basin
    if(step)return step // @basin
  } // @basin
  if(w.progression&&r.clock%24!==h.id%24&&!h.trip&&w.tick<h.nextTrip)return quiet // @basin
  if(r.clock%24!==h.id%24)return {}
  const retreat=h.persona==='Warden'?.50:h.persona==='Hunter'?.23:.32
  if(h.hp<maxHP(h)*retreat||atCamp(r,h)&&h.hp<maxHP(h)*.85){
    const home=camp(r,h.homeCamp)
    if(reachable(r,home,h))return {goal:home,attack:true}
  }
  const enemies=candidates(r,h)
  const target=ground(r)?enemies.find(b=>reachable(r,b,h)||h.cooldown<=w.tick&&line(r,h,b).length):enemies[0]
  if(!target)return {attack:true}
  return {prey:target.id,attack:true,slot:tactic(w,h,dist(h,target)),burst:enemies.filter(b=>dist(h,b)<=3).length>=2}
}
function move(p:XY,target:XY){p.x=target.x;p.y=target.y}
function technique(w:World,r:Region,h:Hero,a:Action,fx:Effect[]){
  const n=available(w,h,a.slot!)
  if(!n)return
  const area=n.effect!=='lance',radius=reach(n)
  const targets=offensive(n)?candidates(r,h,radius).filter(b=>line(r,h,b).length):[]
  if(offensive(n)&&!targets.length)return
  // Determine all marked cells before spending a cooldown. Storm can hit at
  // radius three, but its ground effects share Wave's two-tile footprint.
  const marks:XY[]=[]
  if(targets.length){
    if(area){
      for(let y=Math.max(0,h.y-2);y<=Math.min(r.height-1,h.y+2);y++)
        for(let x=Math.max(0,h.x-2);x<=Math.min(r.width-1,h.x+2);x++){
          const p={x,y}
          if(open(r,p)&&line(r,h,p).length)marks.push(p)
        }
    }else marks.push(...line(r,h,targets.find(b=>b.id===a.prey)??targets[0]))
  }
  const rank=cast(w,h,n),element=affinityOf(w,h)
  fx.push({x:h.x,y:h.y,label:n.name,kind:'burst',tint:element.color})
  for(const p of marks)inscribe(r,p,h,element.reaction)
  if(!area){
    for(const b of targets)if(atPoint(r,b,marks))impact(w,r,b,h,fx,false,h,rank*4)
    return
  }
  for(const b of targets)impact(w,r,b,h,fx,false,h,rank*3+(n.effect==='storm'?6:0))
}
function execute(w:World,r:Region,h:Hero,a:Action,fx:Effect[]){
  const npc=h.mode==='auto'
  if(atCamp(r,h)&&r.clock%5===0)h.hp=Math.min(maxHP(h),h.hp+10)
  const prey=quarry(r,a.prey)
  const gate=a.travel?gates(w.regions,r.id).find(g=>g.to===a.travel):undefined
  if(h.move<=w.tick){
    const blocked=ground(r)?(q:XY)=>!!occupant(r,q):undefined
    let step:XY|undefined
    if(a.dx||a.dy){
      const dx=a.dx||0,dy=a.dy||0
      const p={x:h.x+dx,y:h.y+dy}
      if(Number.isInteger(dx)&&Number.isInteger(dy)&&Math.abs(dx)+Math.abs(dy)===1&&open(r,p))step=p
    }else if(gate){
      if(!dist(h,gate)){
        const dest=w.regions.find(t=>t.id===gate.to)
        if(!dest||!reachable(r,gate,h)||!landing(dest,gate.arrival))return
        move(h,gate.arrival);h.regionId=dest.id;h.visits++;arrive(w,h);h.move=w.tick+2
        h.nextTrip=w.tick+(h.persona==='Warden'?1100:h.persona==='Hunter'?800:500)
        remember(h,'Visited '+spec(dest).name+' on day '+day(w))
        announce(w,h.name+' crossed into '+spec(dest).name+'.')
        return
      }
      step=nextStep(r,h,gate,blocked)
    }else if(prey&&(dist(h,prey)>5||!line(r,h,prey).length))
      step=nextStep(r,h,prey,ground(r)?q=>!!occupant(r,q,prey):undefined)
    else if(a.goal)step=nextStep(r,h,a.goal,blocked)
    if(step){
      h.face=Math.sign(step.x-h.x)||h.face
      move(h,step)
      h.move=w.tick+2
    }
  }
  if(w.progression)return // @basin
  if(a.slot!==undefined)technique(w,r,h,a,fx)
  if(a.burst&&h.burst<=w.tick){
    const hits=candidates(r,h,3).filter(b=>line(r,h,b).length)
    h.burst=w.tick+60
    fx.push({x:h.x,y:h.y,label:'',kind:'burst',tint:affinityOf(w,h).color})
    for(const b of hits)impact(w,r,b,h,fx,true)
  }
  if((a.attack||prey)&&h.cooldown<=w.tick){
    const b=prey&&!prey.spawn?prey:candidates(r,h,6).find(b=>line(r,h,b).length)
    if(b&&dist(h,b)<=6){
      const path=line(r,h,b)
      if(path.length){
        r.bolts.push({path,owner:h.id,target:b.id,origin:{x:h.x,y:h.y}})
        h.cooldown=w.tick+6
        h.face=Math.sign(b.x-h.x)||h.face
        if(!npc)fx.push({x:h.x,y:h.y,label:'',kind:'cast',tint:affinityOf(w,h).color})
      }
    }
  }
}
function damage(w:World,r:Region,b:Beast,h:Hero,n:number,fx:Effect[]){
  if(b.spawn||h.mode==='dormant')return
  b.hp-=n
  fx.push({x:b.x,y:b.y,label:'−'+n,tint:affinityOf(w,h).color,kind:'hit'})
  if(b.hp>0){
    if(!b.assist||b.assist.until<r.clock||b.assist.id===h.id)b.assist={id:h.id,until:r.clock+50}
    return
  }
  sharedHunt(w,r,b,h)
  b.hp=0;b.spawn=r.clock+(b.boss?600:34)
  if(b.boss){
    const msg=h.name+' defeated '+bossOf(w,b).name+' in '+spec(r).name+'.'
    remember(h,msg);announce(w,msg);h.renown+=2;h.ore+=2
  }
  const xp=creature(w,r,b).xp
  h.kills++;h.xp+=xp;reward(w,r,h)
  if(r.id===h.regionId)fx.push({x:h.x,y:h.y,label:'+'+xp+' XP',tint:'#ffe093',kind:'xp'})
  if(h.xp>=needed(h)) {
    h.xp-=needed(h)
    h.level++;h.points++;h.hp=maxHP(h)
    announce(w,h.name+' reached level '+h.level+(h.level===3?' and can claim a crown!':'.'))
    if(r.id===h.regionId)fx.push({x:h.x,y:h.y,label:'Level '+h.level+'!',tint:'#fff1a5',kind:'level'})
  }
}
function impact(w:World,r:Region,b:Beast,h:Hero,fx:Effect[],burst=false,origin:XY=h,extra=0){
  if(w.progression){h.mastery+=1;damage(w,r,b,h,12+Math.min(12,h.power*3)+h.reinforcement*2+(h.path==='fury'?5:0)+fieldOrigin(h,dist(origin,b),false),fx);return} // @basin
  h.mastery++
  const effect=affinityOf(w,h).reaction
  const technique=equipped(w,h)
  let rebound:XY|undefined
  let combo=extra+bonus(w,h,'edge')*2+(technique?.kind===(burst?'burst':'strike')?technique.power:0)
  const heal=(effect==='drain'?3:0)+(technique?.kind==='mend'&&burst?technique.power:0)
  if(heal)h.hp=Math.min(maxHP(h),h.hp+heal)
  if(effect==='burn'){
    b.burned=r.clock+20;b.source=h.id
    if(tile(r,b)===',' && !atPoint(r,b,r.patches))
      r.patches.push({x:b.x,y:b.y,end:r.clock+35,owner:h.id})
  }else if(effect==='chill'){
    if(b.burned>r.clock){
      combo+=5
      fx.push({x:b.x,y:b.y,label:'Steam',kind:'mist',tint:'#e3f5ff'})
    }
    b.chilled=r.clock+30;b.burned=0
    r.patches=r.patches.filter(p=>dist(p,b)>1)
  }else if(effect==='root'){
    const mud=b.chilled>r.clock
    b.rooted=r.clock+(mud?30:16)
    if(mud)fx.push({x:b.x,y:b.y,label:'Mud',kind:'mist',tint:'#cecd95'})
  }
  else if(effect==='push'){
    const p={x:b.x+Math.sign(b.x-origin.x),y:b.y+Math.sign(b.y-origin.y)}
    if(open(r,p)&&reachable(r,p,b)){
      // Preserve impact, damage and lethal landing. Only a surviving collision
      // involving a boss entering, holding or leaving its own lair rebounds.
      const home=b.boss&&bossOf(w,b)
      const nearHome=home&&(!dist(home,b)||!dist(home,p))
      if(r.beasts.some(a=>a!==b&&!a.spawn&&!dist(a,p)&&
        (nearHome||a.boss&&!dist(bossOf(w,a),p))))rebound={x:b.x,y:b.y}
      move(b,p)
      if(b.burned>r.clock&&tile(r,b)===','&&!atPoint(r,b,r.patches))
        r.patches.push({x:b.x,y:b.y,end:r.clock+35,owner:b.source})
    }
  }
  const racial=h.race===0 && dist(origin,b)>=4 || h.race===1 && dist(origin,b)<=2
  damage(w,r,b,h,(burst?20:12)+Math.min(12,h.power*3)+combo+(racial?3:0)+h.reinforcement*2+(h.path==='fury'?5:0),fx)
  if(rebound&&!b.spawn)move(b,rebound)
}
// Freeze membership at tick start, but check live region and combat status.
// Strict improvement keeps the first eligible actor when distances tie.
function nearestHero(w:World,r:Region,b:Beast,actors:Hero[]){
  let victim:Hero|undefined,nearest=7
  for(const h of actors){
    const distance=dist(h,b)
    if(distance<nearest&&h.regionId===r.id&&!atCamp(r,h)&&!duelFor(w,h)){
      victim=h;nearest=distance
    }
  }
  return victim
}
function monster(w:World,r:Region,b:Beast,fx:Effect[],actors:Hero[]) {
  if(b.spawn){if(r.clock>=b.spawn)spawn(w,r,b);return}
  if(r.clock%5===0) {
    const f=atPoint(r,b,r.fields)
    if(f){
      if(f.kind==='chill'||f.kind==='mud')b.chilled=Math.max(b.chilled,r.clock+12)
      if(f.kind==='root'||f.kind==='mud')b.rooted=Math.max(b.rooted,r.clock+6)
      if(f.kind==='push'||f.kind==='steam')b.strike=Math.max(b.strike,r.clock+3)
      if(['burn','steam','flare'].includes(f.kind))damage(w,r,b,w.heroes[f.owner-1],f.kind==='flare'?5:2,fx)
      if(b.spawn)return
    }
    const patch=atPoint(r,b,r.patches)
    const owner=patch?.owner || (b.burned>r.clock?b.source:0)
    if(owner)damage(w,r,b,w.heroes[owner-1],3,fx)
    if(b.spawn)return
  }
  if(b.move>r.clock&&b.strike>r.clock)return
  const victim=nearestHero(w,r,b,actors)
  if(victim && dist(victim,b)<=1) {
    if(r.clock<b.strike)return
    const enemy=creature(w,r,b)
    const rage=b.boss&&b.hp*2<=enemy.hp?bossOf(w,b).rage:0
    const n=incoming(w,victim,enemy.damage+rage+Math.min(8,Math.floor(victim.level/2)))
    victim.hp-=n
    b.strike=r.clock+11
    fx.push({x:victim.x,y:victim.y,label:'−'+n,kind:'wound',tint:'#ff8372'})
    if(victim.hp<=0) {
      if(w.progression)forget(w,victim) // @basin
      victim.falls++;victim.hp=maxHP(victim)
      const home=camp(r,victim.homeCamp)
      if(ground(r))ensure(fixedLanding(r,home))
      move(victim,home)
      announce(w,victim.name+' fell in battle and recovered at camp.')
    }
    return
  }
  if(b.move>r.clock||b.rooted>r.clock)return
  b.move=r.clock+creature(w,r,b).speed*(b.chilled>r.clock?2:1)
  let step:XY|undefined
  if(victim)step=nextStep(r,b,victim,ground(r)?q=>!!occupant(r,q,b):undefined)
  else{
    const options=neighbours(r,b)
    step=options[random(r,options.length)]
    if(r.ranges)step=roam(r,b,options,step,w.heroes) // @basin
  }
  if(step&&dist(step,camp(r,0))>1&&dist(step,camp(r,1))>1 &&
     !occupant(r,step,b))move(b,step)
}
// A reader may fail after another actor, shot or region already acted. Stage
// a single fixed step and publish only after the last read. Retry the same
// inputs at the unchanged tick. Complete authored maps need no draft.
type HostedInputs=Map<number,Action>&{finish?:(w:World)=>void,prepare?:(w:World)=>void,observe?:(id:string,e:Effect[])=>void,arena?:(d:Duel,start?:boolean)=>void} // @host
export function tick(w:World,input:Action={},guests=new Map<number,Action>()):Effect[]{
  if(!(guests as HostedInputs).prepare) // @host
  if(!w.regions.some(r=>r[reader]))return advance(w,input,guests)
  for(const r of w.regions)ensure(ground(r)?.ready!==false,'Connectivity unavailable')
  const originals=new Map<object,object>()
  // The mutable save records form a bounded tree. Share immutable definitions
  // and grids. Map surviving drafts back to the exact objects callers hold,
  // including entries that moved within an array during the step.
  function copy(v:any,commit=false):any{
    if(!v||typeof v!=='object')return v
    const array=Array.isArray(v)
    const out=commit?(originals.get(v)??v):(array?[]:{})
    if(!commit){
      originals.set(out,v)
      if(v[reader])out[reader]=v[reader]
    }else if(array)out.length=v.length
    else for(const k of Object.keys(out))if(!Object.hasOwn(v,k)&&k!=='terrain')delete out[k]
    for(const k of Object.keys(v)){
      if(k==='terrain'||k==='pack'||k==='addons'){
        if(!commit&&!(k==='terrain'&&v[reader]))out[k]=v[k]
      }else out[k]=copy(v[k],commit)
    }
    return out
  }
  const draft=copy(w),fx=advance(draft,input,guests)
  ;(guests as HostedInputs).finish?.(draft) // @host
  copy(draft,true)
  return fx
}
// Region clocks slow down together with local creatures, travel and projectiles.
// Freeze the set of actors before movement so a gate crossing never grants a second turn.
function advance(w:World,input:Action,guests:Map<number,Action>):Effect[]{
  ;(guests as HostedInputs).prepare?.(w) // @host
  w.tick++
  if(w.progression)for(const actor of w.heroes)replenish(actor,w.tick) // @basin
  const lead=player(w),view=lead.regionId
  const groups=new Map<string,Hero[]>()
  for(const h of w.heroes)if(h.mode!=='dormant'){
    if(!groups.has(h.regionId))groups.set(h.regionId,[])
    groups.get(h.regionId)!.push(h)
  }
  const visible:Effect[]=[]
  for(const r of w.regions){
    const actors=groups.get(r.id)??[]
    // An occupied distant region advances every third tick. Quiet regions
    // retain the quarter clock for respawns and hazards, without idle roaming.
    const live=r.id===view||actors.some(h=>guests.has(h.id))
    if(!live&&w.tick%(actors.length?3:4))continue
    const fx:Effect[]=r.id===view?visible:[]
    ;(guests as HostedInputs).observe?.(r.id,fx) // @host
    r.clock++
    if(r.fields.length)r.fields=r.fields.filter(f=>f.end>r.clock)
    if(r.patches.length)r.patches=r.patches.filter(p=>p.end>r.clock)
    if(w.progression&&r.residue.length)r.residue=r.residue.filter(m=>m.end>r.clock) // @basin
    if(!actors.length&&!r.bolts.length&&!r.patches.length&&!r.fields.length){
      for(const b of r.beasts){
        if(b.spawn&&b.spawn<=r.clock)spawn(w,r,b)
        else if(!b.spawn&&b.burned>r.clock&&r.clock%5===0&&b.source)damage(w,r,b,w.heroes[b.source-1],3,fx)
      }
      continue
    }
    if(w.progression)fieldStep(w,r,actors,lead,guests,input,fx,duelFor,brain,steer,execute,damage,line) // @basin
    else // @basin
    for(const h of actors){
      if(duelFor(w,h))continue
      const action=guests.get(h.id)??(h.mode==='auto'?brain(w,r,h):input)
      if(h.mode==='active'||guests.has(h.id))execute(w,r,h,steer(w,r,h,action),fx) // @basin
      else // @basin
      if(!duelFor(w,h))execute(w,r,h,action,fx)
    }
    if(r.bolts.length)r.bolts=r.bolts.filter(bolt=>{
      const h=w.heroes[bolt.owner-1],p=bolt.path[0]
      // A paid shot waits at its current step if the next page is absent.
      if(r[reader])tile(r,p)
      const target=quarry(r,bolt.target)
      const b=occupant(r,p)||
        (bolt.path.length===1&&target&&dist(target,p)<=1?target:undefined)
      fx.push({...p,kind:'bolt',tint:affinityOf(w,h).color,label:''})
      if(b)impact(w,r,b,h,fx,false,bolt.origin)
      bolt.path.shift()
      return !b&&bolt.path.length>0
    })
    if(w.progression&&r.residue.length)for(const b of r.beasts)if(!b.spawn)frost(r,b) // @basin
    for(const b of r.beasts)monster(w,r,b,fx,actors)
  }
  if(w.duels.length){
    const controls=new Map(guests)
    controls.set(lead.id,input)
    w.duels=w.duels.filter(d=>{
      ;(guests as HostedInputs).arena?.(d,true) // @host
      const id=fight(w,d,controls)
      ;(guests as HostedInputs).arena?.(d) // @host
      // The host stores its guest as auto. The input map identifies both seats, even when idle.
      if(id&&w.progression)for(const f of d.fighters)forget(w,w.heroes[f.id-1]) // @basin
      if(id)settle(w,d,id,controls.has(id))
      return !id
    })
  }
  if(w.civ.crises.length)contests(w,guests,trial)
  if(w.tick%DAY===0)daily(w,guests,{commission,pledge,trial})
  return lead.regionId===view?visible:[]
}
