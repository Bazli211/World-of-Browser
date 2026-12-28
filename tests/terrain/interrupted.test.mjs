import {legacy as asOld,historical} from '../forge/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {old,shot,storage} from './reference.mjs'
import {decode} from '../../src/storage.ts'
import {switchHero,command,player,region,tick} from '../../src/engine.ts'
import {reader} from '../../src/regions.ts'

function setup(action){
  const w=decode(JSON.stringify(shot(29,24,31,24))),h=player(w),r=region(w)
  Object.assign(h,{level:12,points:11,mastery:12,affinity:3})
  for(const b of r.beasts.slice(1))Object.assign(b,{hp:0,spawn:100})
  if(action==='bolt')tick(w,{attack:true})
  else if(action!=='burst'){
    assert.ok(command(w,h,'learn:wob.base:'+action))
    assert.ok(command(w,h,'slot:0:wob.base:'+action))
  }
  return w
}

// Preserve the actual objects captured by the caller, including a paid launch.
// Test a live retry and a retry from the exact saved state after interruption.
function interrupt(w,input,guests=new Map(),failOn=1){
  const raw=JSON.stringify(w),control=storage.decode(JSON.stringify(asOld(JSON.parse(raw)))),r=w.regions[1],h=w.heroes[0]
  const bolt=r.bolts[0],beast=r.beasts[0],observed=[]
  assert.deepEqual(decode(raw),w)
  let offline=true,reads=0
  Object.defineProperty(r,reader,{configurable:true,value(x,y){
    if(offline&&x>=32&&x<64&&y<32&&++reads===failOn){
      observed.push([x,y])
      assert.equal(JSON.stringify(w)===raw,true,'reader observed uncommitted changes')
      return undefined
    }
    return r.terrain[y][x]
  }})
  assert.throws(()=>tick(w,input,guests),/unavailable terrain at 32,24/)
  assert.deepEqual(observed,[[32,24]])
  assert.equal(w.heroes[0],h)
  assert.equal(w.regions[1],r)
  assert.equal(r.beasts[0],beast)
  assert.equal(r.bolts[0],bolt)
  assert.equal(JSON.stringify(w)===raw,true,'failed step changed serialized state')
  const restored=decode(JSON.stringify(w))
  assert.deepEqual(asOld(restored),control)
  assert.deepEqual(storage.decode(JSON.stringify(asOld(w))),control)
  offline=false
  const expected=old.tick(control,input,guests)
  for(const state of [w,restored]){
    assert.deepEqual(tick(state,input,guests),expected)
    assert.deepEqual(asOld(state),control)
    assert.deepEqual(asOld(decode(JSON.stringify(state))),control)
    assert.deepEqual(storage.decode(JSON.stringify(asOld(state))),control)
  }
  assert.equal(w.heroes[0],h)
  assert.equal(r.beasts[0],beast)
  // Follow the next idle steps with the same seats. Nothing may fire twice.
  const idle=new Map([...guests.keys()].map(id=>[id,{}]))
  for(let i=0;i<4;i++){
    assert.deepEqual(tick(w,{},idle),old.tick(control,{},idle))
    assert.deepEqual(asOld(w),control)
  }
  return expected
}

for(const action of ['wave','lance','burst','bolt']){
  test('B.1 '+action+' retries one Air impact at a missing page without losing resources',()=>{
    const w=setup(action),r=region(w),h=player(w),paid=h.cooldown
    if(action==='bolt'){
      assert.equal(paid,w.tick+6)
      assert.deepEqual(r.bolts[0].path,[{x:31,y:24}])
    }
    const fx=interrupt(w,action==='burst'?{burst:true}:action==='bolt'?{}:{slot:0})
    assert.equal(fx.filter(f=>f.kind==='hit').length,1)
    assert.deepEqual([h.mastery,h.kills,h.xp,h.cooldown,r.beasts[0].x,r.beasts[0].hp,r.bolts.length],
      [13,1,20,paid,32,0,0])
  })
}

test('B.1 only the last target needs the next page, so earlier kills and marks must wait',()=>{
  const w=setup('wave'),r=region(w),h=player(w)
  Object.assign(r.beasts[1],{x:30,y:24,hp:1,spawn:0})
  const fx=interrupt(w,{slot:0})
  assert.deepEqual(fx.filter(f=>f.kind==='hit').map(f=>f.x),[31,32])
  assert.deepEqual([h.mastery,h.kills],[14,2])
})
test('B.1 two shots resolve in live order when the first pushes a target into the second',()=>{
  const w=setup('burst'),r=region(w),b=r.beasts[0]
  Object.assign(b,{x:30,hp:46})
  Object.assign(r.beasts[1],{x:31,y:24,hp:1,spawn:0})
  r.bolts=[30,31].map((x,i)=>({path:[{x,y:24}],owner:1,target:i,origin:{x:29,y:24}}))
  const fx=interrupt(w,{})
  assert.deepEqual(fx.filter(f=>f.kind==='hit').map(f=>f.x),[31,32])
  assert.deepEqual([b.x,r.beasts[1].hp,player(w).mastery,r.bolts.length],[32,1,14,0])
})
test('B.1 a guest failure after a host kill retries both turns and clocks exactly once',()=>{
  const w=setup('burst')
  assert.ok(switchHero(w,{name:'Mira',race:1,affinity:1},'auto'))
  const lead=player(w),guest=w.heroes[0],home=region(w)
  Object.assign(lead,{x:7,y:10})
  Object.assign(home.beasts[0],{x:8,y:10,hp:1})
  for(const b of home.beasts.slice(1)){delete b.assist;Object.assign(b,{hp:0,spawn:100})}
  const before=w.tick
  interrupt(w,{burst:true},new Map([[guest.id,{burst:true}]]))
  assert.deepEqual([w.tick,lead.kills,guest.kills,lead.mastery,guest.mastery],[before+5,1,1,1,13])
})
test('B.1 a missing middle cell preserves the entire unspent path of a paid shot',()=>{
  const w=setup('burst'),h=player(w),r=region(w)
  h.x=30
  r.beasts[0].x=34
  tick(w,{attack:true})
  const paid=h.cooldown
  assert.deepEqual(r.bolts[0].path.map(p=>p.x),[32,33,34])
  const fx=interrupt(w,{})
  assert.deepEqual(fx.filter(f=>f.kind==='bolt').map(f=>f.x),[32])
  assert.deepEqual([h.cooldown,h.mastery,h.kills,r.bolts.length],[paid,13,1,0])
})
test('B.1 a missing reaction read after the push check also discards the draft',()=>{
  const w=setup('burst'),r=region(w)
  Object.assign(r.beasts[0],{source:1,burned:r.clock+20})
  interrupt(w,{burst:true},new Map(),2)
  assert.deepEqual([r.beasts[0].x,player(w).kills],[32,1])
})
test('B.1 a throwing provider can fail repeatedly without touching row data or the live world',()=>{
  const w=setup('wave'),r=region(w),rows=r.terrain
  const control=storage.decode(JSON.stringify(asOld(w))),missing=new Error('offline page')
  Object.defineProperty(r,'terrain',{configurable:true,get(){assert.fail('bypassed reader')}})
  let offline=true
  r[reader]=(x,y)=>{
    if(offline&&x===32)throw missing
    return rows[y][x]
  }
  for(let i=0;i<2;i++){
    assert.throws(()=>tick(w,{slot:0}),e=>e===missing)
    assert.equal(w.tick,control.tick)
    assert.equal(player(w).mastery,12)
  }
  offline=false
  assert.deepEqual(tick(w,{slot:0}),old.tick(control,{slot:0}))
  delete r[reader]
  Object.defineProperty(r,'terrain',{value:rows,writable:true})
  assert.deepEqual(asOld(w),control)
})
test('B.1 interrupt every read of a combined cast, burst and shot for all base elements',()=>{
  let checked=0
  for(const affinity of [0,1,2,3]){
    const base=setup('wave'),r=region(base)
    player(base).affinity=affinity
    Object.assign(r.beasts[1],{x:30,y:24,hp:1,spawn:0})
    Object.assign(r.beasts[0],{hp:46,source:1,burned:r.clock+20})
    const raw=JSON.stringify(base),input={slot:0,burst:true,attack:true}
    const control=storage.decode(JSON.stringify(asOld(JSON.parse(raw)))),expected=old.tick(control,input)
    // Discover the normal read count with the actual provider. Interrupt one
    // call per trial, including repeated reads of the same cell after a hit.
    const sample=decode(raw),area=region(sample)
    let total=0
    area[reader]=(x,y)=>{total++;return area.terrain[y][x]}
    assert.deepEqual(tick(sample,input),expected)
    assert.equal(JSON.stringify(asOld(sample)),JSON.stringify(control))
    assert.ok(total>0)
    for(let stop=1;stop<=total;stop++){
      const trial=decode(raw),grid=region(trial)
      let reads=0
      grid[reader]=(x,y)=>++reads===stop?undefined:grid.terrain[y][x]
      assert.throws(()=>tick(trial,input),/unavailable terrain/)
      assert.equal(JSON.stringify(trial),raw)
      assert.deepEqual(decode(JSON.stringify(trial)),base)
      assert.deepEqual(tick(trial,input),expected)
      assert.equal(JSON.stringify(asOld(trial)),JSON.stringify(control))
      assert.deepEqual(storage.decode(JSON.stringify(asOld(trial))),control)
      checked++
    }
  }
  console.log('B.1 interrupted reads and exact retries',checked)
})
