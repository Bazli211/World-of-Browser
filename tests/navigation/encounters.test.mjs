import test from 'node:test'
import assert from 'node:assert/strict'
import {tick,trial} from '../../src/engine.ts'
import {assign} from '../../src/expeditions.ts'
import {arrive} from '../../src/exploration.ts'
import {landscape} from '../../src/landscape.ts'
import {species} from '../../src/regions.ts'
import {basin} from './fixtures.mjs'

function scene(fault={}){
  const p=landscape(21,256,160)
  const {w,h,r}=basin(21,{p,terrain:{read(x,y){
    if(fault.active&&++fault.calls===fault.stop)return
    return p.read(x,y)
  }}})
  const ally=w.heroes[1],hunter=w.heroes[2]
  function start(a,x,goal){
    Object.assign(a,{mode:'auto',x,y:8,regionId:r.id})
    arrive(w,a)
    assign(w,a,{x:goal,y:8})
  }
  const b=r.beasts[0]
  Object.assign(b,{x:32,y:8,hp:1,spawn:0,move:90,strike:90})
  return {w,h,r,b,ally,hunter,start}
}
function pair(fault={}){
  const a=scene(fault)
  a.start(a.h,30,32);a.start(a.ally,34,32)
  tick(a.w);tick(a.w)
  return a
}
test('D5 simultaneous off-screen shots across a seam pay exactly one reward',()=>{
  const {w,h,ally,b,r}=pair()
  const xp=species(r,b.kind).xp
  tick(w)
  assert.equal(r.clock,1)
  assert.equal(b.spawn,35)
  assert.deepEqual([h.kills,ally.kills,h.mastery,ally.mastery,h.xp+ally.xp],[1,0,1,0,xp])
  assert.deepEqual(r.bolts.map(p=>p.owner),[ally.id])
  for(let i=0;i<3;i++)tick(w)
  assert.equal(r.bolts.length,0)
  assert.equal(h.x,32)
  while((h.trip||ally.trip)&&w.tick<30)tick(w)
  assert.deepEqual([ally.x,h.kills+ally.kills,h.mastery+ally.mastery,w.heroes.length],[34,1,1,4])
  assert.ok(!h.trip&&!ally.trip)
  assert.equal(w.heroes[h.id-1],h)
  assert.equal(w.heroes[ally.id-1],ally)
})
test('D5 interrupt every read of the contested kill, compare the complete retry',()=>{
  const counter={calls:0},control=pair(counter)
  counter.active=true
  const fx=tick(control.w)
  assert.ok(counter.calls>1)
  for(let stop=1;stop<=counter.calls;stop++){
    const fault={calls:0,stop},a=pair(fault),before=JSON.stringify(a.w)
    fault.active=true
    assert.throws(()=>tick(a.w),/unavailable/)
    assert.equal(JSON.stringify(a.w),before)
    fault.active=false
    assert.deepEqual(tick(a.w),fx)
    assert.equal(JSON.stringify(a.w),JSON.stringify(control.w))
  }
  console.log('D5 contested retries',counter.calls)
})
test('D5 Hunter pursues across 31/32, credits one hit across multiple in-flight shots and resumes its route',()=>{
  const {w,r,b,hunter:h,start}=scene()
  start(h,31,14)
  b.x=39
  for(let i=0;i<3;i++)tick(w)
  assert.equal(h.x,32)
  assert.equal(h.trip.hunt.slot,b.id)
  while(!h.kills&&w.tick<60)tick(w)
  assert.equal(h.kills,1)
  assert.equal(h.mastery,1)
  const due=b.spawn
  assert.equal(due,r.clock+34)
  assert.equal(r.bolts.length,2)
  while(w.tick<90&&h.trip?.phase==='out')tick(w)
  assert.equal(r.bolts.length,0)
  assert.equal(h.mastery,1)
  assert.equal(b.spawn,due)
  assert.equal(h.trip.phase,'back')
  assert.equal(h.kills,1)
})
test('D5 a real ruler battle suspends both trips and leaves exactly one crown',()=>{
  const {w,h,ally,b,start}=scene()
  b.spawn=900;b.hp=0
  start(h,30,48);start(ally,34,14)
  for(const a of [h,ally])Object.assign(a,{level:3,trial:0})
  assert.ok(trial(w,h))
  assert.ok(trial(w,ally))
  assert.equal(w.duels.length,1)
  while(w.duels.length&&w.tick<250){
    tick(w)
    assert.deepEqual([h.x,ally.x],[30,34])
  }
  assert.equal(w.duels.length,0)
  assert.ok([h.id,ally.id].includes(w.crowns[0]))
  assert.deepEqual([h.life.battles.length,ally.life.battles.length],[1,1])
  while((h.trip||ally.trip)&&w.tick<500)tick(w)
  assert.ok(!h.trip&&!ally.trip)
  assert.equal(h.life.battles.length,1)
})
test('D5 simultaneous arrivals preserve both identities and separate return destinations',()=>{
  const {w,h,ally,b,start}=scene()
  Object.assign(b,{hp:0,spawn:1000})
  start(h,30,32);start(ally,34,32)
  for(let i=0;i<6;i++)tick(w)
  assert.deepEqual([h.x,ally.x],[32,32])
  assert.equal(w.heroes.filter(a=>a.regionId===h.regionId).length,2)
  for(let i=0;i<9;i++)tick(w)
  assert.deepEqual([h.x,ally.x],[30,34])
  assert.ok(!h.trip&&!ally.trip)
  assert.equal(new Set(w.heroes.map(a=>a.id)).size,w.heroes.length)
})
