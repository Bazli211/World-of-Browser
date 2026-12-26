import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {openVault} from '../../host/large/vault.mjs'
import {decode,encode} from '../../src/persistence/codec.ts'
import {client} from '../large/client.mjs'
import {arden,fixture} from './handoff.mjs'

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
