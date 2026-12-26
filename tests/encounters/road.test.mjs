import test from 'node:test'
import assert from 'node:assert/strict'
import {modules,road,roadSeeds,saved,fresh} from './stops.mjs'
import {roam} from '../../src/patrol.ts'
const e=await modules()

test('Standing on the road is measured independently of active hunting',async()=>{
  const rows=roadSeeds.map(seed=>road(e,fresh(e,seed,256)))
  assert.deepEqual(road(e,await e.decode(saved('road-55'))),rows.find(r=>r.seed===207))
  // The review tracks levels, it does not cap levelling. Regressions to the
  // original kill and XP totals or a 49-life slot must still fail loudly.
  console.log('G21_STATIONARY',JSON.stringify(rows))
  console.log('G21_LEVEL3',rows.filter(row=>row.level>=3).length)
  assert(rows.reduce((n,r)=>n+r.kills,0)<215)
  assert(rows.map(r=>r.xp).sort((a,b)=>a-b).slice(3,5).reduce((a,b)=>a+b)<780)
  assert(rows.every(r=>!r.falls&&Object.values(r.slots).every(n=>n<49)))
})
test('A pressured range cannot pull a displaced animal back into the same firing lane',()=>{
  const w=fresh(e,207,256),r=w.regions[1],b=r.beasts[3]
  const i=r.ranges[b.id],home={x:i%256,y:i>>8,regionId:r.id}
  Object.assign(b,{x:home.x+14,y:home.y})
  const toward={x:b.x-1,y:b.y}
  for(const mode of ['active','auto']){
    assert.equal(roam(r,b,[toward],toward,[{...home,mode}]),undefined)
    assert.equal(roam(r,b,[toward],toward,[{...home,mode,regionId:w.regions[0].id}])!==undefined,true)
  }
})
