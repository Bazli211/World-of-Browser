import {observed} from './observe.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const {start}=await import('../runes/world.mjs')
const {tick,command,atCamp,switchHero,maxHP}=await import('../../src/engine.ts')
const {camp,dist,ground,open}=await import('../../src/regions.ts')
const {quote}=await import('../../src/reinforcement.ts')
const {workshop}=await import('../../src/runefield.ts')
const {newLife}=await import('../../src/history.ts')
for(const race of [0,1]){
  test('Workshop authority, both locations and all ore and rank combinations '+race,()=>{
    const w=start(race),h=w.heroes[0],r=w.regions[0]
    for(const faction of [0,1])for(const site of [0,1])for(const gap of [0,1,2])
      for(const ore of [0,2,3,6,9])for(const rank of [0,1,2,3]){
        const c=camp(r,site)
        Object.assign(h,{x:c.x+gap,y:c.y+gap,ore,reinforcement:rank,faction})
        const ok=site===race&&gap<=1&&ore>=3&&rank<3
        assert.equal(atCamp(r,h),site===race&&gap<=1)
        assert.equal(quote(w,h).reason==='',ok)
        assert.equal(command(w,h,'forge:'+((rank+1)%4)),false)
        assert.equal(command(w,h,'forge:'+rank),ok)
        assert.deepEqual([h.ore,h.reinforcement],[ore-3*Number(ok),rank+Number(ok)])
      }
    assert.equal(quote(w,{...h}).reason,'inactive')
    h.mode='dormant'
    assert.equal(quote(w,h).reason,'inactive')
  })
  for(const persona of ['Warden','Hunter','Explorer'])test('Free walk, service, departure and deferral '+race+' '+persona,()=>{
    const w=start(race),r=w.regions[0],h=w.heroes[0],c=camp(r,race)
    assert(switchHero(w,{name:'Sky',race:1-race,affinity:0},'auto'))
    Object.assign(h,{x:c.x+(race?-4:4),ore:9,nextTrip:100,persona,life:newLife(persona)})
    for(const b of r.beasts)b.spawn=100
    const offer=()=>workshop(w,r,h,h.hp/maxHP(h))
    for(const patch of [{ore:2},{reinforcement:3},{move:1},{journey:'gate'},{trip:{}},{nextTrip:0},{hp:1}]){
      const saved={...h}
      Object.assign(h,patch)
      assert(!offer())
      Object.assign(h,saved);delete h.trip
    }
    h.soul.pending={};assert(!offer());h.soul.pending=null
    w.civ.crises.push({king:h.id});assert(!offer());w.civ.crises.pop()
    const log=[]
    for(let t=0;t<12;t++)log.push(...observed(tick,w,{},new Map(),1).rows)
    const paid=log.filter(e=>e.kind==='forge'&&e.ok)
    assert.deepEqual(paid.map(x=>[x.t,x.before,x.ore,x.rank]),[[6,9,6,1],[7,6,3,2],[8,3,0,3]])
    assert.equal(log.filter(e=>e.kind==='shop').length,3)
    assert.equal(h.memories.filter(s=>s.includes('Spent 3 ore')).length,3)
    assert(h.memories.length<=6&&h.falls===0)
    for(const e of log.filter(e=>e.reason==='shop'))assert(!e.action.attack)
    h.nextTrip=w.tick
    const pos=h.x
    for(let t=0;t<6;t++)tick(w)
    assert(h.x!==pos||h.y!==c.y)
  })
}
test('Generated camp uses only an admitted local step, no second route',()=>{
  const w=start(),r=w.regions[1],h=w.heroes[0],c=camp(r,0)
  assert(switchHero(w,{name:'Sky',race:1,affinity:0},'auto'))
  Object.assign(h,{regionId:r.id,x:c.x+3,y:c.y,ore:3})
  assert(open(r,h))
  const index=ground(r),router=index.router,real=router.step
  let calls=0
  router.step=(...args)=>{calls++;return real(...args)}
  for(let i=0;i<3;i++)tick(w)
  assert.equal(calls,1)
  assert.equal(dist(h,c),2)
  router.step=()=>undefined
  assert(!workshop(w,r,h,1))
  router.step=real
  h.x+=12
  assert(!workshop(w,r,h,1))
})
