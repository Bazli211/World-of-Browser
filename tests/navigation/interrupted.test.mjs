import test from 'node:test'
import assert from 'node:assert/strict'
import {tick} from '../../src/engine.ts'
import {closeCrossings} from '../../src/generated.ts'
import {ground,landing,live,open,reader} from '../../src/regions.ts'
import {assign} from '../../src/expeditions.ts'
import {arrive} from '../../src/exploration.ts'
import {island,defeat,due,ambush} from './island.mjs'
import {rebuild} from './recovery.mjs'
import {crossings} from './crossings.mjs'
import {basin,across} from './fixtures.mjs'

for(const scenario of ['boss','quiet','camp'])test('D.1-F retry every interrupted read on the isolated '+scenario+' tick',()=>{
  const camp=scenario==='camp'
  const scene=island(21,{howler:!camp,east:camp})
  const {w,r,p,boss,site}=scene
  if(camp)ambush(scene)
  else{
    if(scenario==='boss')defeat(scene)
    else Object.assign(boss,{hp:0,spawn:1})
    due(scene)
    // Force a real lair eviction to exercise failures late in the transaction.
    Object.assign(r.beasts[0],site,{spawn:0,hp:24,move:9999,strike:9999})
  }
  let active=false,reads=0,stop=0,total=0
  const copy=rebuild(scene,false,{...p,read(x,y){
    if(active&&++reads===stop)return
    return p.read(x,y)
  }})
  const before=JSON.stringify(copy),region=copy.regions[1]
  const clean=rebuild(scene,false,{...p,read(x,y){if(active)total++;return p.read(x,y)}})
  const expected=tick(w)
  active=true
  assert.deepEqual(tick(clean),expected)
  assert.ok(total>=2)
  assert.equal(JSON.stringify(clean),JSON.stringify(w))
  for(stop=1;stop<=total;stop++){
    reads=0
    ground(region).router.evict()
    assert.throws(()=>tick(copy),/unavailable/i)
    assert.equal(JSON.stringify(copy),before)
  }
  // Retry without a bridge reopening and check a further 12 ticks.
  active=false
  assert.deepEqual(tick(copy),expected)
  assert.equal(JSON.stringify(copy),JSON.stringify(w))
  if(camp)assert.equal(copy.heroes[0].falls,1)
  else assert.deepEqual(live(region,site).map(b=>b.id),[16])
  for(let i=0;i<12;i++){
    ground(region).router.evict()
    assert.deepEqual(tick(copy),tick(w))
    assert.equal(JSON.stringify(copy),JSON.stringify(w))
  }
  console.log('D.1-F interrupted reads',scenario,total)
})

test('D.1-F failed reopening on a later page leaves the entire barrier in place',()=>{
  const scene=island(),{w,r,p,bridges,site}=scene
  closeCrossings(w,r,bridges)
  let armed=false,reads=0
  const copy=rebuild(scene,false,{...p,page(x,y){
    if(armed&&++reads===2)return
    return p.page(x,y)
  }})
  const rr=copy.regions[1],router=ground(rr).router,revision=router.revision
  const before=JSON.stringify(copy),spans=p.sites.filter(s=>s.kind==='bridge')
  armed=true
  assert.throws(()=>closeCrossings(copy,rr,[]),/unavailable/i)
  assert.equal(JSON.stringify(copy),before)
  assert.equal(router.revision,revision)
  armed=false
  router.evict()
  assert.ok(spans.every(s=>!open(rr,s))&&!landing(rr,site))
  closeCrossings(copy,rr,[])
  closeCrossings(w,r,[])
  assert.ok(spans.every(s=>open(rr,s))&&landing(rr,site))
  assert.deepEqual(tick(copy),tick(w))
  assert.equal(JSON.stringify(copy),JSON.stringify(w))
})

test('D.1-F close the outbound bridge on arrival, restore and walk home over another bridge',()=>{
  for(const seed of [21,20261224,4294967294,41,44,52]){
    const scene=basin(seed),{p,w,r,h}=scene
    const [from,to]=across(p),track=crossings(p)
    Object.assign(h,from,{regionId:r.id});arrive(w,h);assign(w,h,to)
    const steps=[0,0]
    let mirror,arrival=0
    while(w.tick<15000&&h.trip){
      const {x,y}=h
      if(w.tick%149===0)ground(r).router.evict()
      const fx=tick(w)
      if(mirror){
        if(w.tick%107===0)ground(mirror.regions[1]).router.evict()
        assert.deepEqual(tick(mirror),fx)
        assert.equal(JSON.stringify(mirror),JSON.stringify(w))
      }
      if(x===h.x&&y===h.y)continue
      assert.equal(Math.abs(h.x-x)+Math.abs(h.y-y),1)
      steps[arrival?1:0]++
      track.observe(h,w.tick)
      if(!arrival&&h.x===to.x&&h.y===to.y){
        arrival=w.tick
        assert.equal(track.events.length,1)
        closeCrossings(w,r,[track.events[0].id])
        mirror=rebuild(scene)
      }
    }
    assert.ok(arrival&&!h.trip&&!h.falls)
    assert.deepEqual([h.x,h.y],[from.x,from.y])
    assert.deepEqual(track.events.map(e=>e.east),[true,false])
    assert.notEqual(track.events[0].id,track.events[1].id)
    if(seed===21)assert.deepEqual([arrival,w.tick,...steps],[2859,5769,953,969])
    console.log('D.1-F detour',JSON.stringify({seed,arrival,returned:w.tick,steps,events:track.events}))
  }
})

test('D.1-F compare every world and effect after autonomous snapshot recovery',()=>{
  let checks=0,evictions=0
  for(const seed of [41,44,47,50]){
    const {w,r}=basin(seed,{quiet:false})
    const party=w.heroes.slice(0,3)
    const entered=new Set(),returned=new Set()
    let mirror
    while(w.tick<10000&&returned.size<party.length){
      if(w.tick===1001){
        mirror=JSON.parse(JSON.stringify(w))
        const target=mirror.regions[1]
        target[reader]=basin(seed,{quiet:false}).r[reader]
        assert.notEqual(ground(target),ground(r))
        assert.ok(party.some(h=>h.trip))
      }
      if(mirror&&w.tick%101===0){
        ground(mirror.regions[1]).router.evict()
        evictions++
      }
      const fx=tick(w)
      if(mirror){
        assert.deepEqual(tick(mirror),fx)
        assert.equal(JSON.stringify(mirror),JSON.stringify(w))
        checks++
      }
      for(const h of party){
        if(h.regionId===r.id)entered.add(h.id)
        else if(entered.has(h.id))returned.add(h.id)
      }
    }
    assert.equal(returned.size,party.length)
  }
  assert.deepEqual([checks,evictions],[17881,178])
  console.log('D.1-F autonomous snapshot comparisons',checks,'evictions',evictions)
})
