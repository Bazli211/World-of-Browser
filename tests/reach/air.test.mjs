import test from 'node:test'
import assert from 'node:assert/strict'
import {tick} from '../../src/engine.ts'
import {air} from './fixtures.mjs'
for(const limit of [1,2,32])test('disconnected Air landing blocked at page limit '+limit,()=>{
  const {w,b,h}=air(limit)
  const fx=tick(w,{attack:true})
  assert.deepEqual([b.x,b.y,b.hp,h.mastery,h.cooldown],[59,46,20,1,7])
  assert.equal(fx.filter(f=>f.kind==='hit').length,1)
})
test('diagonal landing remains legal within a walking component',()=>{
  const {w,b,h}=air(1)
  Object.assign(h,{x:6,y:7})
  Object.assign(b,{x:7,y:8})
  tick(w,{attack:true})
  assert.deepEqual([b.x,b.y,h.mastery,b.hp],[8,9,1,20])
})
