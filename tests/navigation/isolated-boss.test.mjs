import test from 'node:test'
import assert from 'node:assert/strict'
import {tick} from '../../src/engine.ts'
import {landing,live,ground} from '../../src/regions.ts'
import {island,defeat,due} from './island.mjs'

for(const quiet of [false,true])test('D.1-B a real Howler kill keeps its isolated deadline '+(quiet?'off screen':'in view'),()=>{
  const scene=island(),{w,r,h,site,boss}=scene
  defeat(scene)
  const credit=()=>[h.kills,h.gold,h.mastery,h.xp,h.level,h.renown]
  const earned=credit()
  if(quiet)Object.assign(h,{regionId:w.regions[0].id,x:5,y:10})
  const deadline=due(scene)
  assert.equal(landing(r,site),false)
  const visitor=r.beasts[0]
  Object.assign(visitor,site,{spawn:0,hp:24,move:9999,strike:9999})
  tick(w)
  assert.deepEqual([w.tick,r.clock,boss.hp,boss.spawn],[quiet?2400:601,deadline,180,0])
  assert.deepEqual(live(r,site),[boss])
  assert.ok(ground(r).same(visitor,site)&&!landing(r,visitor))
  assert.equal(visitor.hp,24)
  assert.deepEqual(credit(),earned)
  assert.equal(r.roadblocks.length,3)
})
test('D.1-B a genuinely blocked lair rejects the tick and preserves the pending boss',()=>{
  let blocked=false
  const scene=island(21,{read:(x,y,t)=>blocked&&x===70&&y===30?'#':t})
  const {w,r,boss}=scene
  boss.hp=0;boss.spawn=1
  due(scene)
  const before=JSON.stringify(w)
  blocked=true
  assert.throws(()=>tick(w),/Invalid/)
  assert.equal(JSON.stringify(w),before)
  blocked=false
  tick(w)
  assert.deepEqual([r.clock,boss.hp,boss.spawn],[1,180,0])
})
