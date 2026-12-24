import test from 'node:test'
import assert from 'node:assert/strict'
import {basin} from '../navigation/fixtures.mjs'
import {landscape} from '../../src/landscape.ts'
import {tick} from '../../src/engine.ts'
import {assign} from '../../src/expeditions.ts'
import {arrive} from '../../src/exploration.ts'
import {roundTrip} from './round-trip.mjs'

// Two clocks matter here. The traveller's region runs every third world
// tick. A three-turn occupancy retry therefore takes nine world ticks.
for(const cleared of [true,false])test('E4 resume an occupied destination '+(cleared?'when space returns':'at the twelfth attempt'),async()=>{
  const {w,r,h}=basin(7,{p:landscape(7,128,128),quiet:false})
  Object.assign(h,{x:14,y:8,regionId:r.id})
  arrive(w,h)
  assign(w,h,{x:15,y:8})
  const visitor=r.beasts[0]
  Object.assign(visitor,{kind:0,spawn:0,hp:24,x:15,y:8,move:29,strike:11})
  let restored,seen=0,stopped=0
  while(w.tick<120&&h.trip){
    // Place the blocker in both worlds before the first retry. For the
    // long case repeat legitimate fixture timers to isolate path decisions
    // from melee. No command, actor or timer is supplied to the decoder.
    for(const v of restored?[w,restored]:[w]){
      const b=v.regions[1].beasts[0],at=v.regions[1].clock
      b.x=cleared&&v.tick>=6?16:15
      b.move=at+8;b.strike=at+8
      v.heroes[0].cooldown=v.tick+2
    }
    if(w.tick===3||w.tick===11||w.tick===12||w.tick===101||w.tick===102){
      if(w.tick===3)assert.deepEqual([h.trip.waiting,h.trip.retry,h.trip.attempts],['occupied',4,1])
      if(w.tick===101)assert.deepEqual([h.trip.waiting,h.trip.retry,h.trip.attempts],['occupied',34,11])
      restored=await roundTrip(restored??w)
      assert.equal(JSON.stringify(restored),JSON.stringify(w))
      seen++
    }
    const fx=tick(w)
    if(restored){
      assert.deepEqual(tick(restored),fx)
      assert.equal(JSON.stringify(restored),JSON.stringify(w))
    }
    if(h.trip?.reason==='obstructed')stopped||=w.tick
    if(w.tick===12)assert.equal(h.x,cleared?15:14)
  }
  assert.ok(!h.trip)
  assert.equal(seen,cleared?3:5)
  assert.equal(stopped,cleared?0:102)
  assert.equal(w.news.filter(n=>n.msg.includes('(obstructed)')).length,cleared?0:1)
  assert.equal(h.x,14)
})
