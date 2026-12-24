// Strict form of the 48 independent isolation.mjs and camp.mjs cases.
// No catch-and-reopen fallback. The original clock, outcome, closures and
// ordered effects must agree after independent rebuild and reader replacement.
import test from 'node:test'
import assert from 'node:assert/strict'
import {maxHP} from '../../src/engine.ts'
import {landing,ground,live,camp} from '../../src/regions.ts'
import {island,defeat,due,ambush} from './island.mjs'
import {advanceAndCompare} from './recovery.mjs'

for(const seed of [1,21,28,20261224])for(const closed of [0,2,3]){
  const suffix=' seed '+seed+' closed '+closed
  for(const active of [false,true])test('D.1-E boss '+(active?'active':'off screen')+suffix,()=>{
    const scene=island(seed),{w,r,h,boss,site}=scene
    if(active)defeat(scene)
    else Object.assign(boss,{hp:0,spawn:1})
    const target=due(scene,closed)
    assert.equal(landing(r,site),closed<3)
    assert.ok(ground(r).same(site,{x:69,y:site.y}))
    const rewards=[h.xp,h.level,h.gold,h.renown]
    advanceAndCompare(scene)
    assert.deepEqual([w.tick,r.clock,boss.spawn,boss.hp],[active?601:4,target,0,180])
    assert.equal(target,active?601:1)
    assert.deepEqual(live(r,site),[boss])
    assert.deepEqual([h.xp,h.level,h.gold,h.renown],rewards)
    assert.deepEqual([h.kills,h.mastery],active?[1,1]:[0,0])
  })
  for(const east of [false,true])test('D.1-E camp '+(east?'east':'west')+suffix,()=>{
    const scene=island(seed,{howler:false,east}),{r,h,w}=scene
    ambush(scene,closed)
    const home=camp(r,h.homeCamp)
    assert.equal(landing(r,home),!east||closed<3)
    assert.equal(ground(r).same(home,h),east||closed<3)
    const fx=advanceAndCompare(scene)
    assert.equal(fx.filter(f=>f.kind==='wound').length,1)
    assert.deepEqual([w.tick,h.falls,h.x,h.y,h.hp],[1,1,home.x,home.y,maxHP(h)])
    assert.equal(w.news.filter(n=>n.msg.includes('recovered at camp')).length,1)
  })
}
