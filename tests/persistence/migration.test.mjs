import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {encode,decode} from '../../src/persistence/codec.ts'
import {Vault} from '../../src/persistence/vault.ts'
import {MemoryStore} from '../../src/persistence/database.ts'
import {decode as classic,slots,oldSlots,legacySlots,priorSlots,rollbackKey} from '../../src/storage.ts'
import {createWorld,tick} from '../../src/engine.ts'
import {basin} from './world.mjs'
import {rewrite} from './mutate.mjs'

test('E6 migrate only the labelled synthetic rehearsal, idempotently on a detached copy',async()=>{
  const {w}=basin()
  while(w.tick<200)tick(w)
  const bytes=await encode(w)
  const zero=await rewrite(bytes,(world,maps,manifest)=>{
    manifest.version=0
    manifest.format='wob-generated-synthetic-0'
    world.heroes=world.heroes.map(h=>Object.fromEntries(Object.entries(h).map(([key,value])=>
      key==='journey'?['onward',{hero:h.id,gate:value}]:[key,value])))
  })
  const db=new MemoryStore(),vault=new Vault(db)
  const load=await vault.preview(zero)
  assert.equal(db.rows.size,0)
  const s=await load.confirm()
  assert.equal(s.raw,bytes)
  assert.equal(await encode(await decode(zero)),bytes)
  assert.equal(await encode(await decode(bytes)),bytes)
  const preserved=new Map(db.rows)
  for(const patch of [
    v=>v.heroes[0].onward.hero++,v=>v.heroes[0].onward.gate='missing',
    v=>v.heroes[0].journey='',(v,m,p)=>p.version=2,(v,m,p)=>p.format='wob-generated-1'
  ])await assert.rejects(vault.preview(await rewrite(zero,patch)))
  assert.deepEqual(db.rows,preserved)
  const copy=(await vault.read(s.id)).world
  while(w.tick<216)assert.deepEqual(tick(w),tick(copy))
  assert.equal(copy.heroes[0].regionId,'wob.frontier:basin')
  assert.equal(JSON.stringify(copy),JSON.stringify(w))
})

test('E6 keep Classic slots, backups and same-seed worlds independent of the generated namespace',async()=>{
  const v1=readFileSync('tests/fixtures/vale-v1.json','utf8')
  const v2=readFileSync('tests/fixtures/f03-legacy-v2.json','utf8')
  const v3=JSON.stringify(createWorld(1,'Tala',0,1))
  const db=new MemoryStore(),vault=new Vault(db)
  for(const [keys,raw] of [[legacySlots,v1],[oldSlots,v2],[priorSlots,v3],[slots,v3],[[rollbackKey],v3]]){
    const migrated=classic(raw)
    assert.deepEqual(classic(JSON.stringify(migrated)),migrated)
    for(const key of keys)db.rows.set(key,raw)
    await assert.rejects(vault.preview(raw))
  }
  const before=new Map(db.rows)
  const a=basin(1).w,b=basin(1).w
  b.heroes[0].name='Teal'
  const [first,second]=await Promise.all([a,b].map(async w=>(await vault.preview(await encode(w))).confirm()))
  assert.notEqual(first.id,second.id)
  for(const [key,raw] of before)assert.equal(db.rows.get(key),raw)
  assert.equal((await vault.read(first.id)).world.heroes[0].name,'Arden')
  assert.equal((await vault.read(second.id)).world.heroes[0].name,'Teal')
})
