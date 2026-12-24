// Run from the D7 checkout with Node 24. Deliberately no movement after retirement.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const load=path=>import(pathToFileURL(resolve(path)))
const {basin}=await load('tests/navigation/fixtures.mjs')
const {tick}=await load('src/engine.ts')
const {ground,tile}=await load('src/regions.ts')
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {roundTrip} from './round-trip.mjs'
test('E3 preserve all 156 original autonomous journeys and their precise bank traces',async()=>{
const results=[],snapshots=new Set()
const expected=readFileSync('tests/persistence/frozen/banks.jsonl','utf8').trim().split('\n').map(row=>JSON.parse(row))
for(let seed=1;seed<=52;seed++){
  let {w,r,p}=basin(seed,{quiet:false})
  assert.equal(ground(r).objective,undefined)
  const rows=w.heroes.slice(0,3).map(h=>({seed,id:h.id,persona:h.persona,entered:0,arrived:0,returned:0,crossed:0,east:0,trace:[]}))
  const bridges=p.sites.filter(s=>s.kind==='bridge')
  while(w.tick<10000&&!rows.every(row=>row.returned)){
    if(seed>=25&&seed<=40&&w.tick%137===0)ground(r).router.evict()
    const reason=w.heroes.find(h=>h.trip?.reason==='retreat')?'retreat':
      w.heroes.find(h=>h.trip?.hunt)?'hunter':w.heroes.find(h=>h.trip?.phase==='back')?'return':''
    if(w.tick===1001||reason&&!snapshots.has(reason)){
      if(reason)snapshots.add(reason)
      const before=JSON.stringify(w)
      w=await roundTrip(w)
      r=w.regions[1]
      assert.equal(JSON.stringify(w),before)
    }
    tick(w)
    for(const row of rows){
      if(row.returned)continue
      const h=w.heroes[row.id-1]
      if(h.regionId===r.id){
        if(!row.entered){row.entered=w.tick;row.initial=h.falls}
        if(tile(r,h)==='=')row.crossed||=w.tick
        const bridge=bridges.find(s=>s.y===h.y&&Math.abs(h.x-s.x)<=2)
        if(bridge){
          const at=h.x-bridge.x
          if(!row.trace.length||row.trace.at(-1)[1]!==at)row.trace.push([w.tick,at,bridge.name])
          if(at===2&&row.crossed)row.east||=w.tick
        }
        if(h.trip?.arrived)row.arrived||=w.tick
      }else if(row.entered){
        row.returned=w.tick;row.falls=h.falls-row.initial
      }
    }
  }
  for(const row of rows){
    assert.ok(row.returned&&!row.falls)
    results.push(row)
  }
}

assert.deepEqual(results,expected)
assert.deepEqual([...snapshots].sort(),['hunter','retreat','return'])
console.log('E3 matched 52/52 seeds, 156/156 arrival, crossing, fall and return records')
})
