import test from 'node:test'
import assert from 'node:assert/strict'
import {Vault} from '../../src/persistence/vault.ts'
import {MemoryStore} from '../../src/persistence/database.ts'
import {encode} from '../../src/persistence/codec.ts'
import {tick} from '../../src/engine.ts'
import {basin} from './world.mjs'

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
