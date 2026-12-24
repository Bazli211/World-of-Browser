import assert from 'node:assert/strict'
import test from 'node:test'
import {tick,switchHero} from '../../src/engine.ts'
import {previewMapUpdate} from '../../src/persistence/update.ts'
import {roundTrip} from './round-trip.mjs'
import {basin} from './world.mjs'

test('E3 observe the same next decision on both sides of travel, review and reclaim',async()=>{
  const {w}=basin()
  for(const at of [198,199,200,201,214,215,216,217,699,700,701]){
    while(w.tick<at)tick(w)
    const v=await roundTrip(w)
    assert.equal(JSON.stringify(v),JSON.stringify(w))
    assert.deepEqual(tick(v),tick(w))
    assert.equal(JSON.stringify(v),JSON.stringify(w))
  }
  assert.ok(switchHero(w,{id:1},'dormant'))
  const other=await roundTrip(w)
  assert.equal(other.heroes[3].mode,'dormant')
  for(const world of [other,w])assert.ok(switchHero(world,{id:4},'auto'))
  assert.equal(JSON.stringify(await roundTrip(other)),JSON.stringify(w))
})
test('E3 compatible expansion upgrade preserves intent and an explicitly moved gate revises only its first hop',async()=>{
  const {w,r}=basin()
  while(w.tick<200)tick(w)
  const patch=structuredClone(r.pack),before=JSON.stringify(w)
  patch.version++
  patch.region.name='Upper Basin'
  const preview=await previewMapUpdate(w,patch)
  assert.deepEqual(preview.decisions,[])
  assert.deepEqual(preview.world.heroes,w.heroes)
  assert.equal(preview.world.regions[2].pack.version,2)
  patch.link.from=w.regions[0].id
  patch.link.exit={x:5,y:8}
  await assert.rejects(previewMapUpdate(w,patch),/gate migration/)
  const result=await previewMapUpdate(w,patch,true)
  assert.ok(result.decisions.some(d=>d.hero===1&&d.next===w.regions[0].id))
  assert.equal(result.world.heroes[0].exploration.target,r.id)
  assert.equal(result.world.heroes[0].nextTrip,w.heroes[0].nextTrip)
  assert.equal((await roundTrip(result.world)).heroes[0].journey,w.regions[0].id)
  patch.region.camps.reverse()
  await assert.rejects(previewMapUpdate(w,patch,true),/Incompatible/)
  assert.equal(JSON.stringify(w),before)
})
