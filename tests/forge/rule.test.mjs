import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,player} from '../../src/engine.ts'
import {camp} from '../../src/regions.ts'
import {quote,reinforce} from '../../src/reinforcement.ts'
test('320 combinations of position, authority, rank and funding',()=>{
  const scenarios=['home','diagonal','two','opposite','away','dormant','duel','stale']
  for(const rank of [0,1,2,3])for(const ore of [0,1,2,3,4,5,6,8,9,12])for(const key of scenarios){
    const w=createWorld(21,'Rowan',rank%2,0),live=player(w)
    const h=key==='stale'?{...live}:live
    Object.assign(h,{reinforcement:rank,ore})
    if(key==='diagonal'){h.x++;h.y++}
    if(key==='two')h.x+=2
    if(key==='opposite')Object.assign(h,camp(w.regions[0],1-h.homeCamp))
    if(key==='away')h.y+=4
    if(key==='dormant')h.mode='dormant'
    if(key==='duel')w.duels.push({fighters:[{id:h.id}]})
    const ok=rank<3&&ore>=3&&['home','diagonal'].includes(key)
    const before=structuredClone(w),q=quote(w,h)
    assert.equal(q.cost,3)
    assert.equal(!q.reason,ok)
    assert.deepEqual(w,before)
    assert.equal(reinforce(w,h,rank),ok)
    if(ok){player(before).reinforcement++;player(before).ore-=3}
    assert.deepEqual(w,before)
  }
})
test('One rank per confirmation even after a faction change',()=>{
  const w=createWorld(20,'Mira',1,2),h=player(w)
  Object.assign(h,{ore:9,reinforcement:0,faction:0})
  for(const bad of [undefined,'0',-1,1,null])assert.equal(reinforce(w,h,bad),false)
  const q=quote(w,h)
  assert(reinforce(w,h,q.rank))
  assert(!reinforce(w,h,q.rank))
  assert.equal(quote(w,h,q.rank).reason,'stale')
  assert(reinforce(w,h,quote(w,h).rank))
  assert.deepEqual([h.reinforcement,h.ore],[2,3])
})
