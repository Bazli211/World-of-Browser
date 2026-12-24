import test from 'node:test'
import assert from 'node:assert/strict'
import {tick} from '../../src/engine.ts'
import {assign} from '../../src/expeditions.ts'
import {arrive} from '../../src/exploration.ts'
import {ground} from '../../src/regions.ts'
import {basin,across,seeds} from './fixtures.mjs'

test('D1 retired travellers get only an endpoint and finish both legs under the normal off-screen clock',()=>{
  const rows=[]
  for(const seed of seeds){
    const {w,r,h,p}=basin(seed)
    const [from,to]=across(p)
    // The fixture starts on the western road. No positioning after departure.
    Object.assign(h,from,{regionId:r.id})
    arrive(w,h)
    assign(w,h,to)
    let moves=0,arrival=0
    while(w.tick<15000&&h.trip){
      const {x,y}=h
      tick(w)
      if(x===h.x&&y===h.y)continue
      assert.equal(Math.abs(h.x-x)+Math.abs(h.y-y),1)
      assert.ok(ground(r).same(h))
      moves++
      if(h.x===to.x&&h.y===to.y)arrival||=w.tick
    }
    assert.ok(arrival&&moves>0&&!h.trip&&!h.falls)
    assert.deepEqual([h.x,h.y,h.regionId,h.mode],[from.x,from.y,r.id,'auto'])
    rows.push([seed,arrival,w.tick,moves])
  }
  console.log('D1 retired',JSON.stringify(rows))
})
