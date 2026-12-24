import assert from 'node:assert/strict'
import test from 'node:test'
import {basin} from './world.mjs'
import {tick} from '../../src/engine.ts'
import {reader,ground} from '../../src/regions.ts'

// Control only. A disposable reader never supplies fields to the codec.
test('D.1 future at travel, discovery, review and day boundaries survives cold, warm, reverse and evicted readers',()=>{
  const {w,p}=basin()
  const ends=new Set([199,200,201,215,216,217,699,700,701,1199,1200,1201])
  const cold=basin().r[reader],warm=basin().r[reader],reverse=basin().r[reader]
  for(const i of [0,1,2,3])warm(32*i+1,1)
  for(const i of [3,2,1,0])reverse(32*i+1,1)
  let discovered=false
  while(w.tick<1201){
    const before=JSON.stringify(w),fx=tick(w)
    const first=!discovered&&w.heroes[0].notes?.known?.length
    if(!ends.has(w.tick)&&!first)continue
    if(first)discovered=true
    for(const source of [cold,warm,reverse,basin().r[reader]]){
      const control=JSON.parse(before),r=control.regions[2]
      r[reader]=source
      if(source!==cold&&source!==warm&&source!==reverse)ground(r).router.evict()
      assert.deepEqual(tick(control),fx)
      assert.equal(JSON.stringify(control),JSON.stringify(w),'idle tick '+w.tick)
    }
    if(w.tick===216)assert.equal(w.heroes[0].regionId,p.id)
  }
  assert.ok(discovered)
})
