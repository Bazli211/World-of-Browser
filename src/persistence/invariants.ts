// Extracted by tools/persistence/invariants.mjs. Shared checks only.
import { restPolitics, initialize, validateCiv } from '../civ.ts'
import { checkFields } from '../fields.ts'
import { freshBuild, skillVersion, validateBuild } from '../skills.ts'
import { validateLife } from '../history.ts'
import { definitions, factionsIn, elementsIn, bossesIn, creature, equipped, pinned, registerAddon } from '../extensions.ts'
import type { Addon } from '../extensions.ts'
import { routes } from '../exploration.ts'
import { connected, data, BASE, VALE, MAX_REGIONS, open, spec, camp, species, gates, validatePack, validateTerrain, ensure } from '../regions.ts'
import type { Pack } from '../regions.ts'
import { install, announce, MAX, maxHP, needed, validName, initRegion, legacyFields } from '../engine.ts'
import { validateDuels } from '../arena.ts'
import type { World, Region } from '../engine.ts'
import type { XY } from '../regions.ts'

import {convertRanks} from '../reinforcement.ts'
const uint=(n:number,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max
function checkRegion(w:World,r:Region,i:number){
  const d=spec(r)
  ensure(r.id===d.id&&uint(r.seed,4294967295)&&uint(r.rng,4294967295)&&uint(r.clock,w.tick))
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
export function validateWorld(w:World,geography:(r:Region,i:number)=>void){
  ensure(w.pack===BASE&&uint(w.tick,1e12)&&uint(w.seed,4294967295)&&uint(w.pactUntil,w.tick+600))
  ensure(typeof w.worldId==='string'&&/^[a-zA-Z0-9-]{1,64}$/.test(w.worldId))
  ensure(Array.isArray(w.regions)&&w.regions.length>=1&&w.regions.length<=MAX_REGIONS)
  ensure(Array.isArray(w.heroes)&&w.heroes.length>=3&&w.heroes.length<=MAX+4&&w.heroes.filter(h=>h.owned).length<=MAX)
  ensure(w.heroes.filter(h=>h.mode==='active').length===1)
  ensure(new Set(w.heroes.map(h=>h.name.toLowerCase())).size===w.heroes.length)
  ensure(w.skillVersion===skillVersion)
  definitions(w)
  w.regions.forEach((r,i)=>{geography(r,i);checkRegion(w,r,i)})
  const content=pinned(w),factions=factionsIn(w),elements=elementsIn(w)
  ensure(Array.isArray(w.content)&&w.content.length===content.length&&w.content.every((id,i)=>id===content[i]),'Missing or incompatible region content.')
  w.heroes.forEach((h,i)=>{
    const r=w.regions.find(a=>a.id===h.regionId)
    ensure(r&&open(r,h)&&h.id===i+1&&validName(h.name)&&uint(h.faction,factions.length-1)&&uint(h.race,data.factions.length-1)&&uint(h.affinity,elements.length-1))
    ensure(uint(h.homeCamp,data.factions.length-1))
    ensure(h.skill===''||typeof h.skill==='string'&&(equipped(w,h)?.level??Infinity)<=h.level)
    ensure(['active','auto','dormant'].includes(h.mode)&&h.owned===(i!==1&&i!==2&&(w.civ.members[i].origin===-1))&&(h.owned||h.mode==='auto'))
    ensure(['Explorer','Warden','Hunter'].includes(h.persona)&&['','ward','fury'].includes(h.path))
    ensure(h.journey===''||gates(w.regions,h.regionId).some(g=>g.to===h.journey))
    const {recent,target,stays}=h.exploration
    ensure(Array.isArray(recent)&&recent.length<=w.regions.length&&new Set(recent).size===recent.length)
    ensure(recent.at(-1)===h.regionId&&recent.includes(VALE)&&recent.every(id=>w.regions.some(r=>r.id===id)))
    ensure(Array.isArray(stays)&&stays.length<=recent.length&&new Set(stays.map(s=>s.id)).size===stays.length)
    ensure(stays.every(s=>recent.includes(s.id)&&uint(s.at,w.tick)))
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
  validateDuels(w)
  ensure(Array.isArray(w.news)&&w.news.length<=80&&w.news.every(n=>uint(n.time,w.tick)&&typeof n.msg==='string'&&n.msg.length<=200))
  validateCiv(w)
}
