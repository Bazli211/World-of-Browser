// Give only an endpoint. Close the selected bridge on arrival and trace the return.
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const load=s=>import(pathToFileURL(resolve(s)))
const {basin,across}=await load('tests/navigation/fixtures.mjs')
const {tick}=await load('src/engine.ts'),{assign}=await load('src/expeditions.ts')
const {closeCrossings}=await load('src/generated.ts'),{arrive}=await load('src/exploration.ts')
const {ground}=await load('src/regions.ts')
import test from 'node:test'
import {createHash} from 'node:crypto'
import {roundTrip} from './round-trip.mjs'
test('E4 all six complete detours match D.1 move for move after a cold closure and cold return',async()=>{
const hashes=['aae1b19f1a45438fadfa954328a78f08ed35c329d5a4caf14b062899e844bef8', '02f63aa519ed489bedac8f881e71445e10297dbdb97da5cb0f98e906281f3bd7', '088f0aa5fb662ce03991c4e12ff5840f874e0a319bb6dd66ed5788a3dc798be0', '5113904df82412fe01b5466a5fced7a96d7f50b195ff315c85f5adde28081d2c', '9929870c0479d6018fb1c6df41bb5ba0cb571c92ce19cfb1fb70cd83453568bf', '0179b0a056cfeb97aefffd415b2b347c0e620b3d2d3f516b27ce5bd322b804c6']
for(const seed of [21,20261224,4294967294,41,44,52]){
 let {p,w,h,r}=basin(seed)
 // Preserve the kit's no-combat control using legal timer bounds.
 for(const rival of w.heroes.slice(1,3))rival.mode='auto'
 const guests=new Map([[2,{}],[3,{}]])
 const revive=async()=>{
    const before=JSON.stringify(w)
    w=await roundTrip(w)
    assert.equal(JSON.stringify(w),before)
    h=w.heroes[0];r=w.regions[1]
 }
 const [a,b]=across(p)
 Object.assign(h,a,{regionId:r.id});arrive(w,h);assign(w,h,b)
 const legs=[[[h.x,h.y]],[]],bridges=[new Set(),new Set()]
 let leg=0,arrival=0
 while(h.trip&&w.tick<15000){
  const {x,y}=h
  if(w.tick%149===0)ground(r).router.evict()
  for(const area of w.regions)for(const b of area.beasts)b.spawn=area.clock+34
  tick(w,{},guests)
  if(w.tick===arrival+300)await revive()
  if(x===h.x&&y===h.y)continue
  assert.equal(Math.abs(h.x-x)+Math.abs(h.y-y),1)
  legs[leg].push([h.x,h.y])
  for(const s of p.sites)if(s.kind==='bridge'&&s.x===h.x&&s.y===h.y)bridges[leg].add(s.id)
  if(!leg&&h.x===b.x&&h.y===b.y){
   assert.equal(bridges[0].size,1)
   closeCrossings(w,r,[...bridges[0]])
   leg=1;arrival=w.tick;legs[1].push([h.x,h.y]);await revive()
  }
 }
 assert.ok(arrival&&!h.trip&&!h.falls&&bridges[1].size)
 assert.ok([...bridges[1]].every(id=>!bridges[0].has(id)))
 assert.deepEqual([h.x,h.y],[a.x,a.y])
 const trace=JSON.stringify({seed,a,b,arrival,returned:w.tick,bridges:bridges.map(s=>[...s]),steps:legs.map(l=>l.length-1),legs})
 assert.equal(createHash('sha256').update(trace).digest('hex'),hashes.shift())
 console.log('E4 detour',seed,arrival,w.tick,legs.map(l=>l.length-1))

}
})
