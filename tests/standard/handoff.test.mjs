import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {openVault} from '../../host/large/vault.mjs'
import {decode,encode} from '../../src/persistence/codec.ts'
import {client} from '../large/client.mjs'
import {tick} from '../../src/engine.ts'
import {cancelTrip} from '../../src/expeditions.ts'
import {sharedGame} from '../../host/large/standard.mjs'
import {rewrite} from '../persistence/mutate.mjs'
import {arden,fixture,solo} from './handoff.mjs'

test('G.1-B only the admitted world relinquishes the trip, before the first checkpoint',async t=>{
  const raw=await arden(),{dir,options}=await fixture(t,raw)
  await assert.rejects(openVault(dir,{...options,approve:async seats=>{
    assert.deepEqual(seats.map(s=>s.name),['Rowan','Arden'])
    return false
  }}),/cancelled/)
  assert.deepEqual((await readdir(dir)).filter(f=>f!=='.owner'),[])
  const v=await openVault(dir,options)
  try{
    const {room}=v,{w}=room,h=w.heroes[3]
    assert.equal(h.trip,undefined)
    assert.equal(h.nextTrip,282)
    assert.deepEqual([w.tick,h.id,h.name,h.mode,h.owned,h.regionId,h.x,h.y],[282,4,'Arden','auto',true,w.regions[1].id,15,8])
    assert.match(h.memories[0],/abandoned the expedition \(reclaimed\)/)
    const first=JSON.parse(await readFile(join(dir,'generation-1.json'),'utf8'))
    assert.equal((await decode(first.body)).heroes[3].trip,undefined)
    const c=client(room,1)
    c.poll(0)
    client(room,1,1,c.control).poll(1)
    assert.equal(await encode(w)===first.body,true)
    assert.equal(await readFile(options.restore,'utf8')===raw,true)
    assert.equal((await decode(raw)).heroes[3].trip.phase,'out')
  }finally{await v.close(false)}
})

for(const [at,phase] of [[282,'out'],[1509,'back']]){
  test('G.1-E only the normal reclamation edits at tick '+at,async t=>{
    const w=solo()
    while(w.tick<at)tick(w)
    const h=w.heroes[3],raw=await encode(w),{dir,options}=await fixture(t,raw)
    assert.equal(h.trip.phase,phase)
    if(phase==='back')assert.ok(h.notes.visited.length)
    else assert.deepEqual(w.heroes.filter(a=>a.trip).map(a=>a.name),['Liora','Vex','Arden'])
    const v=await openVault(dir,options)
    try{
      const loaded=v.room.w,guest=loaded.heroes[3]
      assert.equal(guest.trip,undefined)
      assert.equal(guest.nextTrip,at)
      assert.deepEqual(guest.notes,h.notes)
      assert.deepEqual(guest.memories.slice(1),h.memories.slice(0,5))
      assert.match(guest.memories[0],/abandoned the expedition \(reclaimed\)/)
      assert.deepEqual(v.room.seats.map(s=>s.id),[1,4])
      // Compare the entire checkpoint to normal solo reclamation semantics,
      // including other heroes, inventory, rewards, discoveries and news.
      cancelTrip(w,h,'reclaimed')
      assert.ok(await encode(loaded)===await encode(w))
    }finally{await v.close(false)}
  })
}

test('G.1-E idle guest leaves the autonomous Arden and all world bytes untouched',async t=>{
  const w=sharedGame(1,256)
  while(!w.heroes[4].trip&&w.tick<1500)tick(w,{},new Map([[4,{}]]))
  assert.equal(w.heroes[3].name,'Mira')
  assert.equal(w.heroes[3].trip,undefined)
  assert.equal(w.heroes[4].name,'Arden')
  assert.ok(w.heroes[4].trip)
  const raw=await encode(w),{dir,options}=await fixture(t,raw)
  for(const opts of [options,{standard:true}]){
    const v=await openVault(dir,opts)
    try{
      const c=client(v.room,1)
      c.poll(0)
      client(v.room,1,1,c.control).poll(1)
      assert.ok(await encode(v.room.w)===raw)
    }finally{await v.close(false)}
  }
  assert.deepEqual((await readdir(dir)).filter(f=>f.startsWith('generation-')),['generation-1.json'])
})

test('G.1-E checksum-valid cross-region trip still fails before seat approval',async t=>{
  const bad=await rewrite(await arden(),w=>{w.heroes[3].trip.region=w.regions[0].id})
  const {dir,options}=await fixture(t,bad)
  let asked=false
  await assert.rejects(openVault(dir,{...options,approve:async()=>{asked=true;return true}}),/Expedition in the wrong region/)
  assert.equal(asked,false)
  assert.deepEqual((await readdir(dir)).filter(f=>f!=='.owner'),[])
  assert.ok(await readFile(options.restore,'utf8')===bad)
})
