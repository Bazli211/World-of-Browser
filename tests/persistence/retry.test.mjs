// WOB-F05-E-REV-01. Clone the original committed bytes for each independent
// case. Advance by three ticks in every case, including the no-fault control.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Vault} from '../../src/persistence/vault.ts'
import {MemoryStore} from '../../src/persistence/database.ts'
import {encode} from '../../src/persistence/codec.ts'
import {tick} from '../../src/engine.ts'
import {basin} from './world.mjs'

test('E.1-C 16 seeds × three damage states × three interruption counts at 60,000 bytes',async t=>{
  const counts=Array.from({length:3},()=>[0,0,0])
  for(let seed=1;seed<=16;seed++){
    const {w}=basin(seed),base=new MemoryStore()
    while(w.tick<200)tick(w)
    const first=await (await new Vault(base).preview(await encode(w))).confirm()
    tick(w)
    await first.save(w)
    const {id}=first
    for(const [row,slot] of [null,1,0].entries()){
      let uninterrupted
      for(let stops=0;stops<=2;stops++){
        const db=new MemoryStore(),v=new Vault(db)
        db.rows=new Map(base.rows)
        const root=i=>id+'/root/'+i
        if(slot!==null)assert.ok(db.rows.delete(JSON.parse(db.rows.get(root(slot))).refs[0]))
        const session=await v.takeover(id),prior=session.raw
        assert.equal(session.tick,slot===0?200:201)
        db.quota=60000
        v.hook=phase=>{if(phase==='verify:before')throw Error('interrupted after stage')}
        for(let i=0;i<2;i++){
          tick(session.world)
          if(i<stops)await assert.rejects(session.save(session.world),/interrupted after stage/)
          assert.equal((await v.read(id)).raw,prior)
        }
        v.hook=()=>{}
        tick(session.world)
        const expected=await encode(session.world)
        uninterrupted??=expected
        assert.equal(expected,uninterrupted)
        const receipt=await session.save(session.world)
        assert.equal(receipt.tick,session.world.tick)
        assert.equal((await new Vault(db).read(id)).raw,expected)
        assert.ok(!db.rows.has(id+'/stage'))
        // Remove the repaired slot in this disposable instance. The exact
        // pre-repair generation must still be recoverable by itself.
        assert.ok(db.rows.delete(root(slot??1)))
        assert.equal((await new Vault(db).read(id)).raw,prior)
        counts[row][stops]++
      }
    }
  }
  assert.deepEqual(counts,Array.from({length:3},()=>[16,16,16]))
  t.diagnostic('REV-01 healthy / older / newer by interruption count '+JSON.stringify(counts))
})
