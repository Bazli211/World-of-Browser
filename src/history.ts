// Structured history survives the short news feed. Store stable IDs, never copied character data.
import { contact } from './civ.ts'
import { ensure } from './regions.ts'
import type { World, Hero, Region, Beast } from './engine.ts'

export const aims=['Discover new lands','Defend territory','Finish a hunt','Win a crown','Reclaim a crown','Hold the throne']
type Tie={id:number,hunts:number,wins:number,losses:number,last:number}
type Battle={tick:number,opponent:number,faction:number,outcome:'won'|'lost'|'defended'}
type Title={faction:number,start:number|null,end:number|null}
export type Life={goal:string,ties:Tie[],battles:Battle[],titles:Title[]}
export function newLife(persona:string):Life{
  return {goal:aims[persona==='Warden'?1:persona==='Hunter'?2:0],ties:[],battles:[],titles:[]}
}
export function aim(w:World,h:Hero){
  if(w.crowns[h.faction]===h.id)return aims[5]
  if(h.exploration.recent.length<w.regions.length)return aims[0]
  if(h.level>=3&&h.trial<=w.tick)return aims[h.wins?4:3]
  return aims[h.persona==='Warden'?1:2]
}
function tie(h:Hero,other:Hero,time:number){
  let v=h.life.ties.find(t=>t.id===other.id)
  if(!v){
    v={id:other.id,hunts:0,wins:0,losses:0,last:time}
    h.life.ties.push(v)
  }
  v.last=time
  return v
}
export function sharedHunt(w:World,r:Region,b:Beast,h:Hero){
  const a=b.assist,other=a&&w.heroes[a.id-1]
  delete b.assist
  if(!a||!other||other===h||a.until<r.clock||other.regionId!==r.id||other.mode==='dormant')return
  if(h.faction===other.faction){
    w.civ.members[h.id-1].shared=1
    w.civ.members[other.id-1].shared=1
  }else contact(w,h.faction,other.faction).shared=1
  tie(h,other,w.tick).hunts++
  tie(other,h,w.tick).hunts++
}
export function beginReign(w:World,h:Hero){
  h.life.titles.unshift({faction:h.faction,start:w.tick,end:null})
  h.life.titles.length=Math.min(8,h.life.titles.length)
  h.life.goal=aims[5]
}
export function endReign(w:World,h:Hero){
  const t=h.life.titles[0]
  if(t&&t.end===null)t.end=w.tick
  h.life.goal=aims[4]
}
export function battle(w:World,winner:Hero,loser:Hero,defended:boolean){
  tie(winner,loser,w.tick).wins++
  tie(loser,winner,w.tick).losses++
  for(const h of [winner,loser]){
    const opponent=h===winner?loser:winner
    h.life.battles.unshift({tick:w.tick,opponent:opponent.id,faction:h.faction,
      outcome:h===loser?'lost':defended?'defended':'won'})
    if(h.life.battles.length>8)h.life.battles.pop()
  }
  if(!defended){endReign(w,loser);beginReign(w,winner)}
}
export function validateLife(w:World,h:Hero){
  if(!Object.hasOwn(h,'life')){
    h.life=newLife(h.persona)
    // Older saves contain a reign count but no dates. Preserve that uncertainty.
    if(w.crowns[h.faction]===h.id||h.wins)h.life.titles.push({
      faction:h.faction,start:null,end:w.crowns[h.faction]===h.id?null:-1})
    h.life.goal=aim(w,h)
  }
  const {goal,ties,battles,titles}=h.life
  const id=(n:number)=>Number.isInteger(n)&&n>0&&n<=w.heroes.length&&n!==h.id
  const time=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=w.tick
  const faction=(n:number)=>Number.isInteger(n)&&n>=0&&n<w.crowns.length
  ensure(aims.includes(goal)&&Array.isArray(ties)&&ties.length<w.heroes.length&&new Set(ties.map(t=>t.id)).size===ties.length)
  for(const t of ties){
    ensure(id(t.id)&&time(t.last)&&[t.hunts,t.wins,t.losses].every(n=>Number.isSafeInteger(n)&&n>=0))
  }
  ensure(Array.isArray(battles)&&battles.length<=8&&battles.every(b=>id(b.opponent)&&time(b.tick)&&faction(b.faction)&&['won','lost','defended'].includes(b.outcome)))
  ensure(Array.isArray(titles)&&titles.length<=8)
  for(const [i,t] of titles.entries()){
    ensure(faction(t.faction)&&(t.start===null||time(t.start)))
    ensure(t.end===null?i===0&&w.crowns[t.faction]===h.id:t.end===-1&&t.start===null||time(t.end)&&t.end>=(t.start??0))
  }
}
