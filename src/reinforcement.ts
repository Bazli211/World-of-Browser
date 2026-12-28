import type {Hero,Region,World} from './engine.ts'
import {camp,dist} from './regions.ts'
import {duelFor} from './arena.ts'

export const oreCost=3
export const rankCap=3
export const homeWorkshop=(r:Region,h:Hero)=>dist(h,camp(r,h.homeCamp))<=1

// A quote is a projection, never authority to spend. Use the live member on commit.
export function quote(w:World,h:Hero,expected=h.reinforcement){
  const rank=h.reinforcement,r=w.regions.find(a=>a.id===h.regionId)
  const reason=w.heroes[h.id-1]!==h||!r||h.mode==='dormant'?'inactive':
    !Number.isInteger(rank)||rank<0||rank>rankCap||rank!==expected?'stale':
    duelFor(w,h)?'duel':rank===rankCap?'full':!homeWorkshop(r,h)?'camp':
    !Number.isSafeInteger(h.ore)||h.ore<oreCost?'ore':''
  return {rank,cost:oreCost,reason}
}
export function reinforce(w:World,h:Hero,expected:number){
  if(expected===undefined||quote(w,h,expected).reason)return false
  h.ore-=oreCost
  h.reinforcement++
  return true
}

// The caller owns a detached draft. Validate every source rank first.
// Replacing keys in order also preserves the order of all unrelated fields.
export function convertRanks(w:any){
  const old=w.v===3,key=old?'blade':'reinforcement'
  if(!(old||w.v===4)||!Array.isArray(w.heroes)||!w.heroes.every((h:any)=>
    h&&Object.hasOwn(h,key)&&!Object.hasOwn(h,old?'reinforcement':'blade')&&
    Number.isInteger(h[key])&&h[key]>=0&&h[key]<=rankCap))throw Error('Invalid reinforcement record')
  if(old){
    w.heroes=w.heroes.map((h:any)=>Object.fromEntries(Object.entries(h).map(([k,v])=>[k==='blade'?'reinforcement':k,v])))
    w.v=4
  }
}
