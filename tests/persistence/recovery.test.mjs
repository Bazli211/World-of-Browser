import test from 'node:test'
import assert from 'node:assert/strict'
import {Vault} from '../../src/persistence/vault.ts'
import {MemoryStore} from '../../src/persistence/database.ts'
import {encode,digest} from '../../src/persistence/codec.ts'
import {tick} from '../../src/engine.ts'
import {basin} from './world.mjs'

import {editSurface} from '../../src/persistence/surface.ts'
import {tile} from '../../src/regions.ts'

async function pair(){
  const db=new MemoryStore(),v=new Vault(db),{w}=basin()
  while(w.tick<200)tick(w)
  const s=await (await v.preview(await encode(w))).confirm()
  tick(w)
  await s.save(w)
  return {db,v,id:s.id}
}

async function stop(v,s){
  v.hook=p=>{if(p==='verify:before')throw Error('interrupted after staging')}
  await assert.rejects(s.save(s.world),/interrupted after staging/)
  v.hook=()=>{}
}

for(const slot of [0,1])for(const damage of ['body','header']){
  test('E.1-A bounded retries and takeover after damaged '+damage+' in slot '+slot,async()=>{
    const {db,id}=await pair()
    const key=id+'/root/'+slot
    if(damage==='header')db.rows.set(key,'{')
    else assert.ok(db.rows.delete(JSON.parse(db.rows.get(key)).refs[0]))
    const original=new Map(db.rows)
    const v=new Vault(db),s=await v.takeover(id)
    assert.equal(s.tick,slot===1?201:200)
    for(let i=0;i<12;i++){
      if(i===6)db.quota=60000
      tick(s.world)
      await stop(v,s)
      // The complete and incomplete generations both keep every surviving byte.
      for(const [k,val] of original)if(k.startsWith(id+'/')&&k!==id+'/head')assert.equal(db.rows.get(k),val)
      // Tick 201 can reuse the complete body behind a truncated newer header.
      const reuse=damage==='header'&&slot===0&&i===0
      assert.equal(db.rows.size,original.size+(reuse?1:2))
      assert.equal((await v.read(id)).raw,s.raw)
    }
    const fresh=new Vault(db),writer=await fresh.takeover(id)
    for(let i=0;i<16;i++)tick(writer.world)
    const result=await writer.save(writer.world)
    assert.equal(result.tick,s.tick+16)
    assert.ok(!db.rows.has(id+'/stage'))
    assert.equal((await fresh.read(id)).raw,await encode(writer.world))
    db.rows.delete(key)
    assert.equal((await fresh.read(id)).raw,s.raw)
  })
}

function surface(w){
  const r=w.regions.at(-1),p={x:8,y:7}
  while(tile(r,p)!=='.'){p.x++;assert.ok(p.x<r.width)}
  return value=>editSurface(w,r,[{...p,tile:value}])
}

test('E.1-B both roots protect shared terrain and changes even against a conflicting stage claim',async()=>{
  const {db,v,id}=await pair()
  const s=await v.takeover(id),edit=surface(s.world)
  edit(':')
  await s.save(s.world)
  tick(s.world)
  await s.save(s.world)
  const a=JSON.parse(db.rows.get(id+'/root/0')),b=JSON.parse(db.rows.get(id+'/root/1'))
  const shared=a.refs.filter(key=>b.refs.includes(key))
  assert.equal(shared.length,2)
  const change=a.refs[a.manifest.files.findIndex(f=>f.kind==='changes')]
  assert.ok(shared.includes(change))
  db.rows.delete(b.refs[0])
  tick(s.world)
  await stop(v,s)
  const key=id+'/stage',{hash,...record}=JSON.parse(db.rows.get(key))
  assert.deepEqual(record.owned,[0])
  record.owned.push(record.refs.indexOf(change))
  db.rows.set(key,JSON.stringify({...record,hash:await digest(JSON.stringify(record))}))
  const saved=shared.map(k=>db.rows.get(k))
  edit('.')
  await stop(v,s)
  assert.deepEqual(shared.map(k=>db.rows.get(k)),saved)
  assert.equal((await v.read(id)).raw,s.raw)
  await s.save(s.world)
  db.rows.delete(id+'/root/1')
  assert.equal((await v.read(id)).tick,202)
})

test('E.1-B inherited staging allocations stay disposable, even across takeover',async()=>{
  const {db,v,id}=await pair(),s=await v.takeover(id)
  tick(s.world)
  surface(s.world)(':')
  const initial=new Set(db.rows.keys())
  await stop(v,s)
  const key=id+'/stage',a=JSON.parse(db.rows.get(key))
  assert.deepEqual(a.owned,a.refs.flatMap((k,i)=>initial.has(k)?[]:[i]))
  assert.ok(a.owned.length>=2)
  const fresh=new Vault(db),other=await fresh.takeover(id)
  await stop(fresh,{...other,world:s.world})
  const b=JSON.parse(db.rows.get(key))
  assert.deepEqual(b.owned,a.owned)
  assert.deepEqual(b.refs,a.refs)
  tick(other.world);tick(other.world)
  await stop(fresh,other)
  for(const i of a.owned)assert.ok(!db.rows.has(a.refs[i]))
  const snapshot=new Map(db.rows)
  await assert.rejects(s.save(s.world),/Stale/)
  assert.deepEqual(db.rows,snapshot)
})

test('E.1-B uncertain staging and legacy data survive until verified replacement',async()=>{
  for(const reason of ['damaged','legacy','changed header']){
    const {db,v,id}=await pair(),s=await v.takeover(id)
    tick(s.world)
    await stop(v,s)
    const key=id+'/stage',{hash,basis,owned,...root}=JSON.parse(db.rows.get(key))
    const ref=root.refs[0],original=db.rows.get(ref)
    if(reason==='damaged')db.rows.set(key,'{')
    if(reason==='legacy')db.rows.set(key,JSON.stringify({...root,hash:await digest(JSON.stringify(root))}))
    if(reason==='changed header')db.rows.set(id+'/root/1','{')
    tick(s.world)
    await stop(v,s)
    assert.equal(db.rows.get(ref),original)
    assert.equal((await v.read(id)).raw,s.raw)
    await s.save(s.world)
    assert.ok(!db.rows.has(ref))
  }
})

test('E.1-B missing shared geography preserves the instance and requires an independent export',async()=>{
  const {db,v,id}=await pair(),backup=(await v.read(id)).raw
  const roots=[0,1].map(slot=>JSON.parse(db.rows.get(id+'/root/'+slot)))
  const common=roots[0].refs.filter(k=>roots[1].refs.includes(k))
  assert.equal(common.length,1)
  assert.ok(db.rows.delete(common[0]))
  const snapshot=new Map(db.rows)
  await assert.rejects(v.read(id),/No complete checkpoint/)
  await assert.rejects(v.takeover(id),/No complete checkpoint/)
  assert.deepEqual(db.rows,snapshot)
  const fork=await (await v.preview(backup)).confirm()
  assert.notEqual(fork.id,id)
  assert.equal((await v.read(fork.id)).raw,backup)
  for(const [k,value] of snapshot)if(k.startsWith(id+'/'))assert.equal(db.rows.get(k),value)
})

test('E.1-B takeover fences a stale cleanup and a failed replacement rolls back all deletions',async()=>{
  const {db,id,v}=await pair()
  db.rows.set(id+'/root/1','{')
  const old=await v.takeover(id)
  tick(old.world)
  await stop(v,old)
  const previous=new Map(db.rows)
  tick(old.world)
  db.fault=(event,key)=>{if(event==='delete:after'&&key.includes('/body/'))throw Error('abort retirement')}
  await assert.rejects(old.save(old.world),/abort retirement/)
  db.fault=undefined
  assert.deepEqual(db.rows,previous)
  const newer=new Vault(db)
  let after
  v.hook=async phase=>{
    if(phase!=='stage:before')return
    const next=await newer.takeover(id)
    for(let i=0;i<3;i++)tick(next.world)
    await stop(newer,next)
    after=new Map(db.rows)
  }
  await assert.rejects(old.save(old.world),/Stale/)
  assert.deepEqual(db.rows,after)
  assert.equal((await newer.read(id)).raw,old.raw)
})
