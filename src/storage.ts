import { restPolitics, initialize, validateCiv } from './civ.ts'
import { checkFields } from './fields.ts'
import { freshBuild, skillVersion, validateBuild } from './skills.ts'
import { validateLife } from './history.ts'
import { definitions, factionsIn, elementsIn, bossesIn, creature, equipped, pinned, registerAddon } from './extensions.ts'
import type { Addon } from './extensions.ts'
import { routes } from './exploration.ts'
import { connected, data, BASE, VALE, MAX_REGIONS, open, spec, camp, species, gates, validatePack, validateTerrain, ensure } from './regions.ts'
import type { Pack } from './regions.ts'
import { install, announce, MAX, maxHP, needed, validName, initRegion, legacyFields } from './engine.ts'
import { validateDuels } from './arena.ts'
import type { World, Region } from './engine.ts'
import type { XY } from './regions.ts'

import {convertRanks} from './reinforcement.ts'
// RC1 shared the old pair with 0.5.1. Leave it read-only, including mixed pairs.
export const slots=['wob.world.v4.a','wob.world.v4.b']
export const paidSlots=['wob.world.v3.civ3.a','wob.world.v3.civ3.b']
export const priorSlots=['wob.world.v3.a','wob.world.v3.b']
export const rollbackKey='wob.world.before-civ3'
export const oldSlots=['wob.world.v2.a','wob.world.v2.b']
export const legacySlots=['wob.vale.v1.a','wob.vale.v1.b']
export const SAVE_LIMIT=512000
const uint=(n:number,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max
// Copy the original generated state. No generator, progression or event runs during migration.
function migrate(old:any){
  ensure(old.pack===BASE&&Array.isArray(old.heroes)&&Array.isArray(old.bolts))
  const r=initRegion(old.seed,null)
  Object.assign(r,{rng:old.rng,terrain:old.terrain,beasts:old.beasts,patches:old.patches,clock:old.tick})
  r.bolts=old.bolts.map((b:any)=>{
    const h=old.heroes[b.owner-1]
    ensure(h)
    return {...b,origin:{x:h.x,y:h.y}}
  })
  return {v:2,skillVersion,worldId:'legacy-'+old.seed,pack:BASE,seed:old.seed,tick:old.tick,regions:[r],addons:[],content:[BASE],pactUntil:0,duels:[],
    heroes:old.heroes.map((h:any)=>({...h,...legacyFields(h.id),build:freshBuild(),nextTrip:old.tick+150+h.id*30})),
    news:old.news,crowns:old.crowns}
}
function checkRegion(w:World,r:Region,i:number){
  if(!i)ensure(r.id===VALE&&r.pack===null&&r.seed===w.seed)
  else{
    ensure(r.pack)
    validatePack(w.regions.slice(0,i),r.pack)
    ensure(r.terrain.every((row,y)=>r.pack!.region.layout[y]===row))
  }
  const d=spec(r)
  ensure(r.id===d.id&&r.width===d.width&&r.height===d.height&&uint(r.seed,4294967295)&&uint(r.rng,4294967295)&&uint(r.clock,w.tick))
  validateTerrain(r)
  checkFields(w,r)
  if(!i)connected(r,camp(r,0))
  ensure(data.factions.every((_,j)=>open(r,camp(r,j))))
  const xy=(p:XY)=>uint(p.x,r.width-1)&&uint(p.y,r.height-1)
  const owner=(id:number)=>uint(id,w.heroes.length)&&id>0&&w.heroes[id-1].mode!=='dormant'
  const count=factionsIn(w).length,bosses=bossesIn(w,r)
  ensure(Array.isArray(r.influence)&&r.influence.length===count&&r.influence.every(n=>uint(n,10))&&(r.controller===-1||uint(r.controller,count-1)))
  ensure(Array.isArray(r.beasts)&&r.beasts.length===d.capacity+bosses.length)
  r.beasts.forEach((b,index)=>{
    ensure(xy(b)&&open(r,b)&&b.id===index&&uint(b.kind,data.beasts.length+d.species.length-1))
    if(index<d.capacity)ensure(!Object.hasOwn(b,'boss')&&d.pool.includes(species(r,b.kind).id))
    else ensure(b.boss===bosses[index-d.capacity].id&&b.kind===0)
    ensure(uint(b.hp,creature(w,r,b).hp))
    ensure([b.move,b.strike,b.spawn,b.rooted,b.chilled,b.burned].every(n=>uint(n))&&(!!b.spawn===(b.hp===0)))
    ensure(b.source===0||owner(b.source))
    if(b.assist!==undefined)ensure(owner(b.assist.id)&&uint(b.assist.until,r.clock+50)&&!b.spawn)
  })
  ensure(Array.isArray(r.bolts)&&r.bolts.length<64&&r.bolts.every(b=>owner(b.owner)&&xy(b.origin)&&uint(b.target,r.beasts.length-1)&&Array.isArray(b.path)&&b.path.length>0&&b.path.length<=6&&b.path.every(xy)))
  ensure(Array.isArray(r.patches)&&r.patches.length<=r.width*r.height&&r.patches.every(p=>xy(p)&&uint(p.end)&&owner(p.owner)))
}
export function decode(raw:string):World{
  const parsed=readSave(raw)
  const old=parsed.v===1||parsed.v===2
  ensure(old?!Object.hasOwn(parsed,'civ'):(parsed.v===3||parsed.v===4)&&parsed.civ&&parsed.skillVersion===skillVersion)
  if(parsed.v===1)ensure(parsed.heroes.every((h:any)=>!Object.hasOwn(h,'blade')&&!Object.hasOwn(h,'reinforcement')))
  if(parsed.v===2)parsed.v=3
  const w:World=parsed.v===1?{...migrate(parsed),v:4}:parsed
  convertRanks(w)
  ensure(w.pack===BASE&&uint(w.tick,1e12)&&uint(w.seed,4294967295)&&uint(w.pactUntil,w.tick+600))
  ensure(typeof w.worldId==='string'&&/^[a-zA-Z0-9-]{1,64}$/.test(w.worldId))
  ensure(Array.isArray(w.regions)&&w.regions.length>=1&&w.regions.length<=MAX_REGIONS)
  ensure(Array.isArray(w.heroes)&&w.heroes.length>=3&&w.heroes.length<=MAX+(old?2:4)&&w.heroes.filter(h=>h.owned).length<=MAX)
  ensure(w.heroes.filter(h=>h.mode==='active').length===1)
  ensure(new Set(w.heroes.map(h=>h.name.toLowerCase())).size===w.heroes.length)
  if(!Object.hasOwn(w,'addons'))w.addons=[]
  if(!Object.hasOwn(w,'skillVersion')){
    ensure(w.heroes.every(h=>!Object.hasOwn(h,'build')))
    for(const r of w.regions){ensure(!Object.hasOwn(r,'fields'));r.fields=[]}
    w.skillVersion=skillVersion
    for(const h of w.heroes)h.build=freshBuild()
  }
  ensure(w.skillVersion===skillVersion)
  definitions(w)
  w.regions.forEach((r,i)=>checkRegion(w,r,i))
  const content=pinned(w),factions=factionsIn(w),elements=elementsIn(w)
  if(!Object.hasOwn(w,'duels')&&!Object.hasOwn(w,'content'))w.content=content // first F01 build
  ensure(Array.isArray(w.content)&&w.content.length===content.length&&w.content.every((id,i)=>id===content[i]),'Missing or incompatible region content.')
  w.heroes.forEach((h,i)=>{
    const r=w.regions.find(a=>a.id===h.regionId)
    ensure(r&&open(r,h)&&h.id===i+1&&validName(h.name)&&uint(h.faction,factions.length-1)&&uint(h.race,data.factions.length-1)&&uint(h.affinity,elements.length-1))
    if(!old)ensure(h.life&&h.exploration&&h.build&&Object.hasOwn(h,'homeCamp'))
    if(!Object.hasOwn(h,'homeCamp'))h.homeCamp=h.race
    ensure(uint(h.homeCamp,data.factions.length-1))
    if(!Object.hasOwn(h,'skill'))h.skill=''
    ensure(h.skill===''||typeof h.skill==='string'&&(equipped(w,h)?.level??Infinity)<=h.level)
    ensure(['active','auto','dormant'].includes(h.mode)&&h.owned===(i!==1&&i!==2&&(old||w.civ.members[i].origin===-1))&&(h.owned||h.mode==='auto'))
    ensure(['Explorer','Warden','Hunter'].includes(h.persona)&&['','ward','fury'].includes(h.path))
    ensure(h.journey===''||gates(w.regions,h.regionId).some(g=>g.to===h.journey))
    // Old saves recorded the current region and next gate but no complete itinerary.
    if(!Object.hasOwn(h,'exploration'))h.exploration={recent:[...new Set([VALE,h.regionId])],target:h.journey,stays:[{id:h.regionId,at:w.tick}]}
    const {recent,target,stays}=h.exploration
    ensure(Array.isArray(recent)&&recent.length<=w.regions.length&&new Set(recent).size===recent.length)
    ensure(recent.at(-1)===h.regionId&&recent.includes(VALE)&&recent.every(id=>w.regions.some(r=>r.id===id)))
    ensure(Array.isArray(stays)&&stays.length<=recent.length&&new Set(stays.map(s=>s.id)).size===stays.length)
    ensure(stays.every(s=>recent.includes(s.id)&&uint(s.at,w.tick)))
    ensure(target===''?h.journey==='':target!==h.regionId&&routes(w,h.regionId).get(target)?.first===h.journey)
    ensure([h.points,h.power,h.guard,h.level,h.hp,h.kills,h.falls,h.trial,h.xp,h.move,h.cooldown,h.burst,h.wins,h.visits,h.nextTrip,h.ore,h.gold,h.potions,h.renown,h.mastery].every(n=>uint(n)))
    ensure(h.hp>0&&h.hp<=maxHP(h)&&h.level>=1&&h.level<=1e7&&h.xp<needed(h)&&[1,-1].includes(h.face)&&h.power<=4&&uint(h.reinforcement,3)&&uint(h.potions,5))
    validateBuild(w,h)
    ensure(Array.isArray(h.memories)&&h.memories.length<=6&&h.memories.every(s=>typeof s==='string'&&s.length<=200))
    ensure(h.contract===null||w.regions.some(a=>a.id===h.contract!.place)&&uint(h.contract.progress,2))
  })
  ensure(Array.isArray(w.crowns)&&w.crowns.length===factions.length&&w.crowns.every((n,i)=>n===0||uint(n,w.heroes.length)&&n>0&&w.heroes[n-1].mode!=='dormant'&&w.heroes[n-1].faction===i&&w.heroes[n-1].level>=3))
  for(const h of w.heroes){
    validateLife(w,h)
    ensure(!w.crowns.includes(h.id)||h.life.titles[0]?.end===null)
  }
  if(!Object.hasOwn(w,'duels'))w.duels=[] // initial F01 worlds
  validateDuels(w)
  ensure(Array.isArray(w.news)&&w.news.length<=80&&w.news.every(n=>uint(n.time,w.tick)&&typeof n.msg==='string'&&n.msg.length<=200))
  if(old)initialize(w)
  validateCiv(w)
  // Old v3 saves can contain expired contributions from a dormant hero.
  for(const h of w.heroes)if(h.mode==='dormant')restPolitics(w,h.id)
  // Charge fixed data separately so a growing history cannot consume its own reserve.
  const size=JSON.stringify(w).length
  ensure(size<=SAVE_LIMIT)
  if(size>50000){
    const fixed={...w,civ:null,news:[],duels:[],heroes:[],
      regions:w.regions.map(r=>[r.pack,r.terrain])}
    const skills=w.addons.flatMap(a=>a.tree?.nodes??[]).reduce((n,b)=>n+24*(b.id.length+20),0)
    ensure(JSON.stringify(fixed).length+skills<=180000,'Insufficient save space for future history.')
  }
  return w
}
// JSON.parse checks syntax but discards all except the last value of a repeated name.
// Check the original tokens, starting a fresh set for each object, including array items.
function readSave(raw:string,packet=false){
  // One UTF-16 unit can expand to six when escaped. Allow room for rev and the wrapper.
  ensure(typeof raw==='string'&&raw.length<=(packet?6*SAVE_LIMIT+64:SAVE_LIMIT))
  const value=JSON.parse(raw)
  const newer=()=>{throw new DOMException('Newer world version. Keep the original.','NotSupportedError')}
  ensure(value&&typeof value==='object'&&!Array.isArray(value))
  if(!packet&&value.v>4)newer()
  // Compact saves from the writer round-trip exactly only when no field was lost.
  // Handle a native depth failure as an invalid input, before migration touches it.
  try{if(JSON.stringify(value)===raw)return value}
  catch{throw Error('Invalid save structure')}
  const stack:Set<string>[]=[]
  let duplicate=false,world=false
  for(const [token,colon] of raw.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[[\]{}]/g)){
    if(world&&!colon&&token[0]==='"'){
      // Even a discarded world may require a newer reader. Preserve its write fence.
      try{readSave(JSON.parse(token))}catch(e){if((e as Error).name==='NotSupportedError')throw e}
    }
    world=false
    if(token==='{'||token==='['){
      ensure(stack.length<128)
      stack.push(new Set())
    }else if(token==='}'||token===']')stack.pop()
    else if(colon){
      const names=stack.at(-1)!,name=token.slice(1,-colon.length-1)
      const key=name.includes('\\')?JSON.parse(token.slice(0,-colon.length)):name
      if(names.has(key)){
        if(!packet&&stack.length===1&&key==='v')newer()
        duplicate=true
      }
      world=packet&&stack.length===1&&key==='world'
      names.add(key)
    }
  }
  ensure(!duplicate,'Duplicate save field')
  return value
}
type Store=Pick<Storage,'getItem'|'setItem'>
function latest(store:Store,keys:string[],onError=()=>{},mode:'load'|'write'|'previous'='load'){
  const values=keys.map((key,i)=>{
    let raw
    try{raw=store.getItem(key)}catch(error){
      // A temporarily unreadable slot might still be the last good copy.
      if(mode==='write')throw error
      onError();return
    }
    if(raw==null)return
    try{
      const {rev,world}=readSave(raw,true)
      const w=decode(world)
      ensure(uint(rev))
      if(mode==='previous'&&!upgrading(world))return
      return {rev,w,i,source:world as string}
    }catch(e){if((e as Error).name==='NotSupportedError')throw e;onError()}
  })
  return values.sort((a,b)=>(b?.rev||0)-(a?.rev||0))[0]
}
export function load(store:Store,unreadable=()=>{}){
  let recovered=false
  const warn=()=>{recovered=true}
  const current=latest(store,slots,warn)
  const previous=current??latest(store,paidSlots,warn)??latest(store,priorSlots,warn)
  const fallback=!current&&recovered
  const found=previous??latest(store,oldSlots,warn)??latest(store,legacySlots,warn)
  if(!found&&recovered)unreadable()
  return found&&{...found,recovered,fallback}
}
// Only inspect already validated input. Keep the exact source text, never
// a serialization of the migrated object. No recovery writes during preview.
export function upgrading(source:string){
  const data=JSON.parse(source)
  return data.v!==4
}
export function originals(store:Store){
  const result:string[]=[]
  try{
    const first=store.getItem(rollbackKey)
    if(first){decode(first);if(upgrading(first))result.push(first)}
  }catch{}
  for(const keys of [paidSlots,priorSlots,oldSlots,legacySlots]){
    const prior=latest(store,keys,undefined,'previous')?.source
    if(prior&&!result.includes(prior))result.push(prior)
  }
  return result
}
export function save(store:Store,w:World,source?:string){
  ensure(w.v===4)
  const world=JSON.stringify(w)
  decode(world)
  // Keep the first rollback export even when live rotation is temporarily unavailable.
  if(source!==undefined)decode(source)
  if(source&&upgrading(source)){
    const first=store.getItem(rollbackKey)
    if(first==null)store.setItem(rollbackKey,source)
    else{decode(first);ensure(upgrading(first))}
    ensure(store.getItem(rollbackKey)===(first??source),'Backup interrupted')
  }
  const last=latest(store,slots,undefined,'write')
  const rev=(last?.rev||0)+1
  ensure(uint(rev))
  const raw=JSON.stringify({rev,world})
  const slot=slots[last?.i===0?1:0]
  store.setItem(slot,raw)
  if(store.getItem(slot)!==raw)throw Error('Write interrupted')
}

/* #standard
#classic */
// Browser-only authority. Every read in a family refers to the same captured bytes.
// Preserve the legacy family, slot and exact envelope, even before conversion.
type Inspection=ReturnType<typeof inspect>
export function inspect(db?:Store){
  const raw:Record<string,string|null>={},bad=new Set<string>()
  let error='',damaged=false
  for(const family of [slots,paidSlots,priorSlots,oldSlots,legacySlots]){
    const [head,tie]=family.map(key=>{
      try{raw[key]=(db||localStorage).getItem(key)??null}
      catch{error||='read';return}
      try{
        const copy=latest({getItem:()=>raw[key],setItem:()=>{}},[key],()=>{damaged=true})
        if(copy)return {key,...copy}
        bad.add(key)
      }catch{error='version'}
    }).sort((a,b)=>(b?.rev||0)-(a?.rev||0))
    if(head){
      if(tie&&head.rev===tie.rev&&head.source!==tie.source)error||='tie'
      return {raw,bad,head,tie,error,damaged,older:damaged&&family!==slots}
    }
  }
  return {raw,bad,error,damaged}
}
type Parent={head?:{key:string},raw:Inspection['raw'],error:string}
export function matches(a:Parent,b:Inspection,omit?:string){
  return !a.error&&!b.error&&a.head?.key===b.head?.key&&
    Object.keys(a.raw).every(k=>a.raw[k]===b.raw[k]||k===omit&&b.bad.has(k))
}
export type Writer={base:Parent,attempt?:{key:string,packet:string},blocked?:boolean}
export function rotate(db:Store,s:Writer,w:World,source?:string){
  if(s.blocked)return false
  let now=inspect(db)
  const owns=()=>{
    if(now.error==='read')throw Error()
    const a=s.attempt
    return !now.error&&a&&now.head?.key===a.key&&now.raw[a.key]===a.packet
  }
  // Once confirmed, retain only the published packet. Never retain decoded worlds
  // or pin obsolete destination bytes for the lifetime of an active journey.
  const adopt=()=>{
    const {key,packet}=s.attempt!
    s.base={raw:{[key]:packet},error:'',head:{key}}
    s.attempt=undefined
  }
  const stop=()=>{s.blocked=true;return false}
  if(owns()){
    adopt()
    if(JSON.stringify(w)===now.head!.source)return true
  }else if(!matches(s.base,now,s.attempt?.key))return stop()
  s.attempt=undefined
  // Reuse the existing validator, backup and rotation rules on the inspected pair.
  // Never publish if the selection changed during backup preparation.
  save({
    getItem:k=>k in now.raw&&!s.attempt?now.raw[k]:db.getItem(k),
    setItem(k,v){
      if(slots.includes(k)){
        if(Object.keys(now.raw).some(key=>(db.getItem(key)??null)!==now.raw[key]))throw Error()
        s.attempt={key:k,packet:v}
      }
      db.setItem(k,v)
    }
  },w,source)
  now=inspect(db)
  if(!owns())return stop()
  adopt()
  return true
}
// #end
// Stage an additive install or compatible revision. A dependent pack pins its parent version.
// Existing terrain, creature identities, gates and both camps must stay in place.
export function stagePack(current:World,p:Pack|Addon){
  const w=structuredClone(current)
  if(p.api===2||p.api===3){
    registerAddon(w,p as Addon)
    announce(w,(p as Addon).name+' installed at version '+p.version+'.')
    return decode(JSON.stringify(w))
  }
  ensure('region' in p)
  const index=w.regions.findIndex(r=>r.pack?.id===p.id)
  if(index===-1)install(w,p)
  else{
    const area=w.regions[index],prior=area.pack!
    validatePack(w.regions.slice(0,index),p)
    const geometry=(pack:Pack)=>JSON.stringify([pack.region.id,pack.region.camps.map(c=>[c.x,c.y]),
      pack.link.from,pack.link.entry.x,pack.link.entry.y,pack.link.exit.x,pack.link.exit.y,pack.region.species.map(b=>b.id)])
    ensure(p.version>prior.version&&geometry(prior)===geometry(p),'Incompatible pack revision.')
    area.pack=structuredClone(p)
    w.content[index]=p.id+'@'+p.version
    announce(w,spec(area).name+' updated to version '+p.version+'.')
  }
  return decode(JSON.stringify(w))
}
