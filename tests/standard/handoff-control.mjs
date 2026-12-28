import {legacy as asOld,historical} from '../forge/compare.mjs'
// Run only against the frozen pre-repair engine. The live candidate must
// pass separate positive tests, even if the old failure is reproducible.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {arden,fixture,cross,prior} from './handoff.mjs'
const {openVault}=await prior()

test('G.1-A dcab72c lost the guest crossing at its first scheduled save',async t=>{
  const raw=historical(await arden()),{dir,options,root}=await fixture(t,raw)
  let v=await openVault(dir,options)
  try{
    const {w}=v.room
    assert.equal(w.heroes[3].trip.phase,'out')
    const {arrived,deadline}=await cross(v)
    assert.deepEqual([arrived,deadline,v.room.durable],[286,300,282])
    assert.equal(w.heroes[3].trip.region,w.regions[1].id)
    assert.equal(w.heroes[3].regionId,w.regions[0].id)
    assert.match(v.room.pause,/Save paused/)
    assert.equal(await v.save(),false)
    await assert.rejects(v.exportTo(join(root,'backup.json')),/Expedition in the wrong region/)
    assert.equal(await v.close(),false)
    v=null
    v=await openVault(dir,{standard:true})
    assert.equal(v.room.w.tick,282)
    assert.equal(v.room.w.heroes[3].regionId,w.regions[1].id)
    assert.equal(await readFile(options.restore,'utf8'),raw)
    console.log('G1_CONTROL',JSON.stringify({arrived,deadline,reopened:v.room.w.tick,exportRejected:true}))
  }finally{await v?.close(false)}
})
