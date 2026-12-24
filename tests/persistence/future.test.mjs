// Node 24, run at candidate checkout root. No changes after retirement except cache eviction on the replay copy.
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const load=s=>import(pathToFileURL(resolve(s)))
const {basin}=await load('tests/navigation/fixtures.mjs'),{tick}=await load('src/engine.ts')
const {ground,reader,tile}=await load('src/regions.ts')
import {roundTrip} from './round-trip.mjs'
import test from 'node:test'
import {readFileSync} from 'node:fs'
test('E4 mirrored futures on the four independent seeds with 17,881 ordered world and effect checks',async()=>{
const expected=readFileSync('tests/persistence/frozen/fresh.jsonl','utf8').trim().split('\n').map(row=>JSON.parse(row))
let total=0
for(const seed of [41,44,47,50]){
 const {w,r,p}=basin(seed,{quiet:false})
 const rows=w.heroes.slice(0,3).map(h=>({seed,id:h.id,type:h.persona,entered:0,crossed:0,site:null,discovered:0,return:0,falls:0,reasons:[]}))
 assert.ok(!ground(r).objective)
 assert.equal(w.heroes[3].mode,'active')
 let mirror,checks=0,evictions=0
 for(let j=0;j<10000&&!rows.every(a=>a.return);j++){
  if(j===1001 && seed%3===2){
   mirror=await roundTrip(w)
   assert.notEqual(ground(mirror.regions[1]),ground(r))
  }
  const effects=tick(w)
  if(mirror){
   if(j%101===0){ground(mirror.regions[1]).router.evict();evictions++}
   assert.deepEqual(tick(mirror),effects)
   assert.ok(JSON.stringify(mirror)===JSON.stringify(w),'snapshot mismatch '+seed+' '+j)
   checks++
  }
  assert.ok(w.heroes[3].mode==='active'&&w.heroes[3].regionId===w.regions[0].id)
  for(const row of rows){
   if(row.return)continue
   const h=w.heroes[row.id-1]
   if(h.regionId===r.id){
    if(!row.entered){row.entered=w.tick;row.initial=h.falls}
    if(tile(r,h)==='=')row.crossed||=w.tick
    if(h.trip?.reason&&!row.reasons.includes(h.trip.reason))row.reasons.push(h.trip.reason)
    if(h.trip?.arrived&&!row.discovered){
      const s=p.sites.find(x=>x.id===h.trip.survey.site)
      assert.ok(s&&h.notes.visited.includes(s.id)&&h.notes.known.includes(s.id))
      assert.ok(w.news.some(m=>m.msg.includes(h.name+' discovered '+s.name)))
      row.site=s.name;row.discovered=h.trip.arrived
    }
   }else if(row.entered){
    assert.equal(h.regionId,w.regions[0].id)
    assert.equal(h.trip,undefined)
    row.return=w.tick;row.falls=h.falls-row.initial
   }
  }
 }
 assert.deepEqual({seed,rows,checks,evictions},expected.find(row=>row.seed===seed))
 total+=checks
 console.log('E4 replay',seed,checks,evictions)
}
assert.equal(total,17881)
})
