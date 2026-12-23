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
