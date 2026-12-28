// Only the pinned E.1 control accepts a quota refusal. Candidate tests
// always call rotations() without the reference flag.
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {basin} from './world.mjs'
import {MemoryStore} from '../../src/persistence/database.ts'
import {Vault} from '../../src/persistence/vault.ts'
import {encode,digest} from '../../src/persistence/codec.ts'
import {tick} from '../../src/engine.ts'

export function inventory(db,id){
  const roots=[0,1].map(i=>JSON.parse(db.rows.get(id+'/root/'+i)))
  const live=new Set(roots.flatMap(r=>r.refs))
  const bodies=[...db.rows].filter(([k])=>k.startsWith(id+'/body/'))
  const unused=bodies.filter(([k])=>!live.has(k))
  return {bytes:db.bytes(),bodies:bodies.length,unused:unused.length,extraBytes:db.bytes(new Map(unused)),
    keys:unused.map(([k])=>'body-'+bodies.findIndex(([key])=>k===key)),serials:roots.map(r=>r.serial)}
}

export async function fixture(seed=1,schedule='cleanup:before'){
  const db=new MemoryStore(),v=new Vault(db),other=new Vault(db)
  const {w}=basin(seed)
  while(w.tick<200)tick(w)
  const writer=await (await v.preview(await encode(w))).confirm(),id=writer.id
  tick(w)
  await writer.save(w)
  const prior=writer.raw
  let next
  v.hook=async phase=>{
    if(phase===schedule)throw Error('power stop')
    if(phase==='receipt:after'&&schedule==='handoff')next=await other.takeover(id)
  }
  tick(w)
  const receipt=await writer.save(w).catch(error=>{
    assert.equal(schedule,'receipt:before')
    assert.equal(error.message,'power stop')
    return null
  })
  v.hook=()=>{}
  return {db,v,writer,id,w,prior,receipt,other,next}
}

export async function rotations(reference=false){
  if(reference)assert.equal(await digest(readFileSync('src/persistence/vault.ts','utf8').replaceAll('\r\n','\n')),
    '125aade47497d97b3b4f971859e2047071da577ea82f4d620e9dcb8826eb50ba')
  const results=[]
  for(let seed=1;seed<=16;seed++)for(const schedule of ['normal','receipt:before','cleanup:before','handoff']){
    const {db,id,w,prior,receipt,other,next}=await fixture(seed,schedule)
    const owner=next??await other.takeover(id)
    const committed=await encode(w)
    assert.equal(owner.raw,committed)
    assert.equal(owner.serial,3)
    const before=inventory(db,id)
    assert.equal(before.unused,schedule==='normal'?0:1)
    assert.ok(!db.rows.has(id+'/stage'))
    db.quota=60000
    tick(w)
    const goal=await encode(w)
    let result
    if(reference&&schedule!=='normal'){
      await assert.rejects(owner.save(w),{name:'QuotaExceededError'})
    }else{
      result=await owner.save(w)
      assert.equal(result.tick,203)
      assert.equal(result.serial,4)
      assert.equal(inventory(db,id).unused,0)
    }
    const view=await other.read(id)
    assert.equal(view.raw,result?goal:committed)
    for(const slot of [0,1]){
      const copy=new MemoryStore()
      copy.rows=new Map(db.rows)
      copy.rows.delete(id+'/root/'+(1-slot))
      const recovered=await new Vault(copy).read(id)
      assert.equal(recovered.raw,slot?committed:result?goal:prior)
    }
    results.push({alias:'world-'+results.length,seed,schedule,before,quota:db.quota,receipt,
      result:result??'QuotaExceededError',source:view.source,tick:view.tick,serial:view.serial,
      slot:result?0:1,sha256:await digest(view.raw),original:reference?null:await digest((await import('../forge/compare.mjs')).historical(view.raw)),after:inventory(db,id)})
  }
  assert.equal(results.filter(r=>r.tick===203).length,reference?16:64)
  return results
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  for(const row of await rotations(process.argv.includes('--reference')))console.log(JSON.stringify(row))
