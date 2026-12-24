import test from 'node:test'
import assert from 'node:assert/strict'
import {tick,maxHP} from '../../src/engine.ts'
import {ground,landing,camp} from '../../src/regions.ts'
import {island,ambush} from './island.mjs'

for(const east of [false,true])test('D.1-C one lethal hit, one recovery at the '+(east?'isolated':'western')+' home camp',()=>{
  const scene=island(21,{howler:false,east}),{w,r,h}=scene
  ambush(scene)
  const home=camp(r,h.homeCamp)
  assert.equal(landing(r,home),!east)
  assert.equal(ground(r).same(home,h),east)
  const effects=tick(w)
  assert.deepEqual([w.tick,r.clock,h.falls,h.x,h.y,h.hp],[1,1,1,home.x,home.y,maxHP(h)])
  assert.equal(effects.filter(f=>f.kind==='wound').length,1)
  assert.equal(r.roadblocks.length,3)
  tick(w)
  assert.equal(h.falls,1)
  assert.equal(w.news.filter(n=>n.msg.includes('recovered at camp')).length,1)
})

test('D.1-C a blocked camp or missing tile cannot commit a fall, duplicate damage or discard closures',()=>{
  let fault=false
  const scene=island(21,{howler:false,east:true,read:(x,y,t)=>fault!==false&&x===70&&y===30?fault:t})
  const control=island(21,{howler:false,east:true})
  ambush(scene);ambush(control)
  const {w,h,r}=scene,before=JSON.stringify(w)
  for(fault of ['#',undefined]){
    assert.throws(()=>tick(w),/Invalid|unavailable/)
    assert.equal(JSON.stringify(w),before)
    assert.equal(h.falls,0)
    ground(r).router.evict()
  }
  fault=false
  assert.deepEqual(tick(w),tick(control.w))
  assert.equal(h.falls,1)
  assert.equal(JSON.stringify(w),JSON.stringify(control.w))
})
