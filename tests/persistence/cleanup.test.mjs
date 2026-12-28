import assert from 'node:assert/strict'
import test from 'node:test'
import original from './e1-control.json' with {type:'json'}
import {rotations} from './rotation.mjs'

test('E.2-B all 64 saves succeed at the original cap and match uninterrupted play',async()=>{
  const rows=await rotations()
  for(const row of rows){
    const control=original.controls[row.seed-1]
    assert.equal(row.before.bytes-32*(2+row.before.unused),row.schedule==='normal'?control.cleanBytes:control.deferredBytes)
    assert.equal(row.original,control.digest203)
  }
  assert.equal(rows.length,original.healthy+original.blocked)
})

import {fixture,inventory} from './rotation.mjs'
import {Vault} from '../../src/persistence/vault.ts'
import {encode,digest} from '../../src/persistence/codec.ts'
import {tick} from '../../src/engine.ts'

const stop=phase=>{if(phase==='verify:before')throw Error('stopped')}

test('E.2-B delete precedes insertion and both roll back on a fault',async()=>{
  const {db,v,id,writer,w}=await fixture()
  const before=new Map(db.rows),events=[]
  db.fault=(op,key)=>{
    if(!key.includes('/body/')||op.startsWith('read'))return
    events.push(op)
    if(op==='put:before')throw Error('stop insertion')
  }
  tick(w)
  await assert.rejects(writer.save(w),/stop insertion/)
  assert.deepEqual(events,['delete:before','delete:after','put:before'])
  assert.deepEqual(db.rows,before)
  db.fault=undefined
  const duplicate=await (await v.preview(writer.raw)).confirm()
  const unrelated=()=>[...db.rows].filter(([k])=>k.startsWith(duplicate.id+'/')||k.startsWith('@'))
  const saved=unrelated()
  db.quota=db.bytes()-inventory(db,id).extraBytes+18000
  assert.equal((await writer.save(w)).tick,203)
  assert.deepEqual(unrelated(),saved)
})

test('E.2-B unused incoming bytes survive staging and remain disposable after interruption',async()=>{
  const {db,v,id,writer,w}=await fixture()
  tick(w)
  const key=id+'/body/'+crypto.randomUUID(),raw=await encode(w)
  db.rows.set(key,JSON.parse(raw).bodies[0])
  v.hook=stop
  await assert.rejects(writer.save(w),/stopped/)
  const stage=JSON.parse(db.rows.get(id+'/stage'))
  assert.equal(stage.refs[0],key)
  assert.ok(stage.owned.includes(0)&&db.rows.has(key))
  tick(w)
  await assert.rejects(writer.save(w),/stopped/)
  assert.ok(!db.rows.has(key))
  assert.equal((await v.read(id)).tick,202)
  v.hook=()=>{}
  await writer.save(w)
  const same=await writer.save(w)
  assert.equal(same.serial,5)
  assert.equal(same.writes,0)
})

test('E.2-B ambiguous pairs never authorize early collection or mutate a read',async()=>{
  for(const kind of ['absent','invalid','missing','semantic','future','legacy','old serial','unknown key','temporary']){
    const {db,v,id,writer,w}=await fixture()
    const key=id+'/root/0',{hash,...meta}=JSON.parse(db.rows.get(key))
    if(kind==='absent')db.rows.delete(key)
    if(kind==='invalid')db.rows.set(key,'{')
    if(kind==='missing')db.rows.delete(meta.refs[0])
    if(kind==='legacy')db.rows.set(id+'/stage',db.rows.get(key))
    if(kind==='unknown key')db.rows.set(id+'/body/foreign','reserved')
    if(['semantic','future','old serial'].includes(kind)){
      if(kind==='semantic'){
        const a=JSON.parse(db.rows.get(meta.refs[0]))
        a.heroes[0].x=-1
        const changed=JSON.stringify(a)
        db.rows.set(meta.refs[0],changed)
        Object.assign(meta.manifest.files[0],{hash:await digest(changed),bytes:Buffer.byteLength(changed)})
      }
      if(kind==='future')meta.manifest.version++
      if(kind==='old serial')meta.serial=3
      meta.checksum=await digest(JSON.stringify(meta.manifest))
      db.rows.set(key,JSON.stringify({...meta,hash:await digest(JSON.stringify(meta))}))
    }
    const before=new Map(db.rows)
    if(kind==='temporary')db.fault=op=>{if(op==='read:after')throw Error('temporary read error')}
    if(kind!=='future'&&kind!=='temporary'){
      await v.read(id)
      await v.list()
      await v.preview(writer.raw)
      assert.deepEqual(db.rows,before)
    }
    tick(w)
    v.hook=stop
    await assert.rejects(writer.save(w),kind==='future'?{name:'NotSupportedError'}:kind==='temporary'?/temporary/:/stopped/)
    for(const [k,value] of before)if(k!==id+'/stage')assert.equal(db.rows.get(k),value,kind)
    if(kind==='unknown key'){
      v.hook=()=>{}
      await writer.save(w)
      assert.equal(db.rows.get(id+'/body/foreign'),'reserved')
    }
  }
})
