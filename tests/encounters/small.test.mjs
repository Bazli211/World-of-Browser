import {legacy as asOld,historical} from '../forge/compare.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {modules,fresh,follow} from './stops.mjs'
import {walk,cases,digest} from './small.mjs'
import {steer} from '../../src/steering.ts'
import {closeCrossings} from '../../src/generated.ts'

const e=await modules()

for(const c of cases)test('Uninterrupted small return, including a cold start before the old warning '+c.seed,async()=>{
  const w=fresh(e,c.seed,128)
  const {before,result}=await walk(e,w,true,c.tick-36)
  assert.equal(digest(historical(before)),c.before)
  assert.equal(result.arrival,345)
  assert(result.home&&!result.falls&&!result.warning)
  const cold=await walk(e,await e.decode(before))
  assert.equal(cold.result.save,result.save)
  assert(!cold.result.warning)
  const quiet=await walk(e,await e.decode(before),false)
  assert(quiet.result.home&&!quiet.result.kills&&!quiet.result.falls&&!quiet.result.warning)
})

test('Nearby encounters still use live positions on the small map',()=>{
  // Treating nearby pursuers as distant wanderers caused extra reversals.
  for(const seed of [15,108,907]){
    const result=follow(e,fresh(e,seed,128),'spire',true)
    assert(result.home&&!result.falls&&!result.warning,JSON.stringify(result))
  }
})

test('Manual movement, new goals, closed bridges and genuine occupancy still take precedence',()=>{
  const w=fresh(e,1007,128),r=w.regions[1],h=e.player(w)
  while(h.regionId!==r.id&&w.tick<100)e.tick(w,{travel:r.id})
  assert.equal(h.regionId,r.id)
  const index=e.ground(r),goal=index.sites.find(s=>s.name==='Sun Spire')
  const bridges=index.crossings.filter(c=>c.kind==='bridge')
  const start={x:h.x,y:h.y},ready={...w,tick:h.move}
  const command={goal,dx:1}
  assert.equal(steer(ready,r,h,command),command)
  const prey={goal,prey:0}
  assert.equal(steer(ready,r,h,prey),prey)
  closeCrossings(w,r,bridges.map(c=>c.id))
  for(let t=0;t<30;t++)e.tick(w,{goal})
  assert.equal(e.dist(h,start),0)
  assert.match(e.trailWatch().observe(w,goal),/closed/)
  closeCrossings(w,r,[])
  const dest={x:h.x+1,y:h.y},watch=e.trailWatch(),b=r.beasts[0]
  Object.assign(b,dest,{spawn:0,strike:1000,move:1000})
  for(let t=0;t<=24;t++){
    e.tick(w,{goal:dest})
    assert(e.dist(h,b)>0)
    const issue=watch.observe(w,dest)
    if(t<24)assert.equal(issue,undefined)
    else assert.match(issue,/creature/)
  }
  b.x++
  e.tick(w,{goal:dest})
  assert.equal(e.dist(h,dest),0)
  e.tick(w,{goal:start})
  e.tick(w,{goal:start})
  assert.equal(e.dist(h,start),0)
})
