import {roundTrip} from './round-trip.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {basin} from '../navigation/fixtures.mjs'
import {landscape} from '../../src/landscape.ts'
import {tick,switchHero} from '../../src/engine.ts'
import {assign} from '../../src/expeditions.ts'
import {arrive} from '../../src/exploration.ts'
import {closeCrossings} from '../../src/generated.ts'
import {ground} from '../../src/regions.ts'
import {validateIntent} from '../../src/persistence/intent.ts'

function party(){
  const scene=basin(21,{p:landscape(21,128,128),quiet:false})
  const {w,h,r,p}=scene,hunter=w.heroes[2]
  for(const [i,actor] of [h,hunter].entries()){
    Object.assign(actor,{x:14+i*3,y:8,regionId:r.id})
    arrive(w,actor)
  }
  const bridges=p.sites.filter(s=>s.kind==='bridge')
  assign(w,h,{x:70,y:bridges[0].y})
  assign(w,hunter,{x:5,y:8})
  Object.assign(r.beasts[0],{x:18,y:8})
  return {...scene,hunter,ids:bridges.map(s=>s.id)}
}
function rejected(w,object,overrides){
  const snapshot={...object}
  Object.assign(object,overrides)
  const raw=JSON.stringify(w)
  assert.throws(()=>validateIntent(w),JSON.stringify(overrides))
  assert.equal(JSON.stringify(w),raw)
  for(const key in overrides)if(!Object.hasOwn(snapshot,key))delete object[key]
  Object.assign(object,snapshot)
}

test('E3 preserve two independent expeditions, stale observations, active pursuit and regional retry',async()=>{
  const {w,h,hunter,r,ids}=party()
  closeCrossings(w,r,ids)
  const old=h.trip.revision
  validateIntent(w)
  assert.equal(JSON.stringify(await roundTrip(w)),JSON.stringify(w))
  assert.ok(old.endsWith('[]'))
  for(let n=0;n<3;n++)tick(w)
  assert.equal(h.trip.waiting,'disconnected')
  assert.equal(h.trip.retry,r.clock+60)
  assert.equal(hunter.trip.hunt.slot,0)
  validateIntent(w)
  assert.equal(JSON.stringify(await roundTrip(w)),JSON.stringify(w))
  for(const defect of [{slot:r.beasts.length},{until:r.clock+17},{resume:1}])rejected(w,hunter.trip.hunt,defect)
  for(const defect of [{attempts:12},{waiting:'unknown'},{retry:r.clock+61},{region:'bad'},
    {origin:{x:87,y:1}},{target:{x:1,y:-1}},{phase:'back'},{progress:w.tick+1},{moves:w.tick+1},
    {revision:'bad'},{revision:ground(r).key+JSON.stringify([...ids].reverse())},
    {revision:ground(r).key+'["wob.frontier:old"]'},{reason:'retreat'},{purpose:'unknown'}])
    rejected(w,h.trip,defect)
  closeCrossings(w,r,[])
  validateIntent(w)
  assert.equal(JSON.stringify(await roundTrip(w)),JSON.stringify(w))
  assert.notEqual(h.trip.revision,old)
  for(let n=0;n<3;n++)tick(w)
  assert.equal(h.trip.revision,old)
  assert.equal(h.trip.waiting,'')
  assert.ok(switchHero(w,{id:h.id},'dormant'))
  assert.ok(!h.trip&&hunter.trip)
  validateIntent(w)
  assert.equal(JSON.stringify(await roundTrip(w)),JSON.stringify(w))
})

test('E3 validate a scheduled first gate against the static graph while its way is sealed',async()=>{
  const {w,h,r,ids}=party()
  delete h.trip
  Object.assign(h,{x:70,y:30})
  h.exploration.target=h.journey=w.regions[0].id
  closeCrossings(w,r,ids)
  assert.equal(ground(r).same(h),false)
  validateIntent(w)
  assert.equal(JSON.stringify(await roundTrip(w)),JSON.stringify(w))
  rejected(w,h,{journey:'bad'})
  rejected(w,h.exploration,{target:''})
  rejected(w,h.exploration,{target:r.id})
  h.journey=''
  validateIntent(w)
  assert.equal(JSON.stringify(await roundTrip(w)),JSON.stringify(w))
  closeCrossings(w,r,[])
  validateIntent(w) // reopened before the traveller's next turn
  assert.equal(JSON.stringify(await roundTrip(w)),JSON.stringify(w))
  rejected(w,h.exploration,{target:'unknown'})
  const other=w.heroes[1]
  other.exploration.target=r.id
  rejected(w,other,{journey:''})
})

test('E3 natural surveys keep reasons and allow independent discovery eviction without learning on load',async()=>{
  const {w,h,p}=basin(21,{quiet:false})
  while(w.tick<3000&&!h.trip?.survey?.site)tick(w)
  assert.equal(w.tick,2724)
  const before=JSON.stringify(w),s=h.trip.survey
  validateIntent(w)
  assert.equal(JSON.stringify(await roundTrip(w)),JSON.stringify(w))
  assert.equal(JSON.stringify(w),before)
  for(const defect of [{heading:4},{segments:98},{site:''},{site:'bad'},{label:'Unknown'},{why:'rewritten'}])
    rejected(w,s,defect)
  rejected(w,h.notes,{known:[]})
  rejected(w,h.notes,{visited:['unknown']})
  rejected(w,h.notes,{visited:[s.site,s.site]})
  h.notes.visited=[p.sites.find(a=>!h.notes.known.includes(a.id)).id]
  validateIntent(w)
  assert.equal(JSON.stringify(await roundTrip(w)),JSON.stringify(w))
})
