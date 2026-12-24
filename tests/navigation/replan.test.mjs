import test from 'node:test'
import assert from 'node:assert/strict'
import {tick} from '../../src/engine.ts'
import {assign} from '../../src/expeditions.ts'
import {arrive} from '../../src/exploration.ts'
import {ground,open} from '../../src/regions.ts'
import {closeCrossings} from '../../src/generated.ts'
import {landscape} from '../../src/landscape.ts'
import {crossings as trace} from './crossings.mjs'
import {basin,across} from './fixtures.mjs'

function start(seed=21,fault={}){
  const p=landscape(seed)
  const {w,h,r}=basin(seed,{p,terrain:{
    page:(x,y)=>fault.page?undefined:p.page(x,y),
    read:(x,y)=>fault.tile?undefined:p.read(x,y)
  }})
  const [a,b]=across(p)
  Object.assign(h,a,{regionId:r.id});arrive(w,h)
  assign(w,h,b)
  const crossings=kind=>p.sites.filter(s=>s.kind===kind)
  return {w,h,r,a,b,p,crossings,router:ground(r).router}
}
function run({w,h,a,b,p},kind){
  const track=trace(p,kind)
  track.observe(h,w.tick)
  let reached=false
  for(let i=0;i<15000&&h.trip;i++){
    tick(w)
    if(h.x===b.x&&h.y===b.y)reached=true
    track.observe(h,w.tick)
  }
  assert.ok(!h.trip&&reached)
  assert.deepEqual([h.x,h.y],[a.x,a.y])
  assert.deepEqual(track.events.map(e=>e.east),[true,false])
  return [...new Set(track.events.map(e=>e.id))]
}
for(const seed of [21,20261224,4294967294])test('D3 close the selected crossing in flight, seed '+seed,()=>{
  const trip=start(seed),{w,h,r,router,crossings,b}=trip
  for(let i=0;i<60;i++)tick(w)
  for(const kind of ['bridge','pass']){
    // Find the crossing the current route would use. Never give that trace
    // or an alternative crossing to the traveller.
    let pos=h,selected
    const sites=crossings(kind)
    for(let i=0;i<3000&&!selected;i++){
      pos=router.step(pos,b)
      selected=sites.find(s=>s.x===pos.x&&s.y===pos.y)
    }
    assert.ok(selected)
    closeCrossings(w,r,[selected.id])
    assert.equal(open(r,selected),false)
    if(kind==='bridge'){
      const used=run(trip,kind)
      assert.ok(used.length&&!used.includes(selected.id))
      console.log('D3 reroute',seed,selected.id,used)
      assign(w,h,b)
      for(let i=0;i<60;i++)tick(w)
    }else{
      const used=run(trip,kind)
      assert.ok(used.length&&!used.includes(selected.id))
    }
  }
})

test('D3 no repeated searches while sealed, recovery on reopen and bounded abandonment',()=>{
  const trip=start(),{w,h,r,router,crossings,a}=trip
  for(let i=0;i<60;i++)tick(w)
  const all=crossings('bridge').map(s=>s.id)
  closeCrossings(w,r,all)
  for(let i=0;i<3;i++)tick(w)
  assert.equal(h.trip.waiting,'disconnected')
  const n=router.stats.searches
  for(let i=0;i<120;i++)tick(w)
  assert.equal(router.stats.searches,n)
  closeCrossings(w,r,all.slice(1))
  assert.deepEqual(run(trip,'bridge'),[all[0]])
  assign(w,h,trip.b)
  closeCrossings(w,r,crossings('pass').map(s=>s.id))
  for(let i=0;i<300&&h.trip;i++)tick(w)
  assert.ok(!h.trip)
  assert.deepEqual([h.x,h.y],[a.x,a.y])
})

test('D3 temporary occupancy, invalid updates, missing face, missing route and late step all recover',()=>{
  const fault={},trip=start(21,fault),{w,h,r,crossings,router}=trip
  const bridge=crossings('bridge')[0]
  assert.throws(()=>closeCrossings(w,r,['bad']),/Unknown/)
  fault.page=true
  assert.throws(()=>closeCrossings(w,r,[bridge.id]),/unavailable/)
  assert.equal(router.revision,0)
  fault.page=false
  const visitor=r.beasts[0]
  Object.assign(visitor,{x:bridge.x,y:bridge.y,hp:30,spawn:0,move:9999,strike:9999})
  assert.throws(()=>closeCrossings(w,r,[bridge.id]),/Occupied/)
  Object.assign(visitor,{spawn:100000,hp:0})
  const control=start()
  for(let i=0;i<2;i++){tick(w);tick(control.w)}
  for(const kind of ['page','tile']){
    const before=JSON.stringify(w)
    router.evict()
    fault[kind]=true
    assert.throws(()=>tick(w),/unavailable/i)
    assert.equal(JSON.stringify(w),before)
    fault[kind]=false
  }
  assert.deepEqual(tick(w),tick(control.w))
  assert.deepEqual(h,control.h)
  assert.equal(r.clock,control.r.clock)
})
test('D3 an occupied destination waits and retries after its visitor leaves',()=>{
  const {w,h,r}=basin(7,{p:landscape(7,128,128)})
  Object.assign(h,{x:14,y:8,regionId:r.id});arrive(w,h)
  assign(w,h,{x:15,y:8})
  const visitor=r.beasts[0]
  Object.assign(visitor,{spawn:0,hp:32,x:15,y:8,move:90,strike:90})
  h.cooldown=90
  for(let i=0;i<3;i++)tick(w)
  assert.equal(h.trip.waiting,'occupied')
  assert.equal(h.x,14)
  visitor.x=16
  for(let i=0;i<9;i++)tick(w)
  assert.equal(h.x,15)
  assert.equal(visitor.hp,32)
})
