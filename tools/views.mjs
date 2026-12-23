// Seat-scoped packet and command prototype. No partial packet is ever a save.
import {bounded,ensure} from '../src/regions.ts'
import {address,contentId} from './geography.mjs'

export const schema='wob-view-1'
const uint=x=>bounded(x,0,Number.MAX_SAFE_INTEGER)
const bound=(s,p)=>p.schema===schema&&s.session===p.session&&s.world===p.world&&s.seat===p.seat
const context=p=>typeof p.area==='string'&&contentId(p.area)&&['region','arena'].includes(p.kind)
const same=(s,p)=>s.kind===p.kind&&s.area===p.area
export function receive(state,p){
  if(!bound(state,p)||!context(p)||!uint(p.tick)||!uint(p.rev)||p.rev<=state.rev||p.tick<state.tick)return 'stale'
  const full=p.base===null
  if(!full&&(!same(state,p)||state.rev!==p.base||p.rev!==p.base+1))return 'resync'
  ensure(Array.isArray(p.cells)&&p.cells.length<=9216)
  const cells=full?new Map():new Map(state.cells)
  for(const [id,value] of p.cells){
    ensure(bounded(id,0,999999)&&bounded(value,0,255))
    cells.set(id,value)
  }
  ensure(cells.size<=9216)
  const {tick,rev,kind,area}=p
  Object.assign(state,{tick,rev,kind,area,cells})
  return 'ok'
}

export function cast(s,p){
  if(s.area!==s.bounds.id||!bound(s,p)||!uint(p.seq)||!p.seq)return 'reject'
  if(p.seq<=s.ack)return 'duplicate'
  if(p.seq!==s.ack+1||!same(s,p)||s.rev!==p.base||p.actor!==s.hero.id)return 'resync'
  const {actor,target,x,y,slot}=p,h=s.hero,e=s.targets.get(target)
  if(!bounded(slot,0,2)||!h.skills[slot]||!e||e.hp<=0||e.x!==x||e.y!==y)return 'reject'
  try{address(s.bounds,x,y)}catch{return 'reject'}
  const {reach,cost,ready}=h.skills[slot]
  if(Math.max(Math.abs(h.x-x),Math.abs(h.y-y))>reach||ready>s.tick||h.energy<cost)return 'reject'
  h.energy-=cost
  s.pending.push({actor,target,x,y,slot})
  s.rev++
  s.ack=p.seq
  return 'ok'
}
