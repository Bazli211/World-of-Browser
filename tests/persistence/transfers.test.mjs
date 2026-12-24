import assert from 'node:assert/strict'
import test from 'node:test'
import {Vault} from '../../src/persistence/vault.ts'
import {tick} from '../../src/engine.ts'
import {encode,decode,digest} from '../../src/persistence/codec.ts'
import {editSurface} from '../../src/persistence/surface.ts'
import {tile} from '../../src/regions.ts'
import {fixture,inventory} from './rotation.mjs'
import {MemoryStore} from '../../src/persistence/database.ts'
import {basin} from './world.mjs'

function paint(w,value){
  const r=w.regions.at(-1),q={x:8,y:7}
  while(tile(r,q)!=='.'&&tile(r,q)!==':'){q.x++;assert.ok(q.x<r.width)}
  editSurface(w,r,[{...q,tile:value}])
}
async function transfers(seed,count,early,mixed=false){
  let {w}=basin(seed)
  const db=new MemoryStore()
  while(w.tick<200)tick(w)
  let v=new Vault(db),s=await (await v.preview(await encode(w))).confirm()
  const id=s.id,rows=[]
  const root=i=>JSON.parse(db.rows.get(id+'/root/'+i))
  tick(w)
  await s.save(w)
  let control=await decode(s.raw)
  for(let n=1;n<=count+1;n++){
    const next=new Vault(db),defer=early&&n<=count
    const displaced=root((s.serial+1)%2).refs
    let successor
    v.hook=async phase=>{if(defer&&phase==='receipt:after')successor=await next.takeover(id)}
    assert.deepEqual(tick(w),tick(control))
    if(mixed)for(const world of [control,w])paint(world,n%3?':':'.')
    const expected=await encode(control)
    const result=await s.save(w)
    assert.equal(result.cleanupPending,defer)
    assert.equal(result.serial,n+2)
    assert.equal(result.tick,201+n)
    if(n<=count)s=successor??await next.takeover(id)
    assert.equal(s.raw,expected)
    assert.ok(!db.rows.has(id+'/stage'))
    const live=new Set([...root(0).refs,...root(1).refs])
    const extra=[...db.rows.keys()].filter(k=>k.startsWith(id+'/body/')&&!live.has(k))
    assert.deepEqual(extra.sort(),defer?displaced.filter(k=>!live.has(k)).sort():[])
    if(!mixed)assert.ok(extra.length<=1)
    rows.push({seed,early,mixed,tick:s.tick,serial:s.serial,...inventory(db,id),digest:await digest(expected)})
    v=next
    w=s.world
  }
  return rows
}

test('E.2-C every rotation keeps only the immediately displaced generation',async t=>{
  for(const seed of [1,21,53,4294967295]){
    const runs=[await transfers(seed,256,true)]
    if(seed===1){
      const normal=await transfers(seed,32,false),early=await transfers(seed,32,true)
      assert.deepEqual(early.map(x=>x.digest),normal.map(x=>x.digest))
      assert.deepEqual(early.slice(-2).map(x=>[x.tick,x.unused]),[[233,1],[234,0]])
      runs.push(normal,early,await transfers(seed,32,true,true))
    }
    for(const rows of runs){
      assert.equal(rows.at(-1).unused,0)
      t.diagnostic(JSON.stringify({seed,early:rows[0].early,mixed:rows[0].mixed,transfers:rows.length-1,
        peakUnused:Math.max(...rows.map(x=>x.unused)),peakExtra:Math.max(...rows.map(x=>x.extraBytes))}))
      if(process.env.WOB_ROTATION_SAMPLES==='1')console.log('ROTATIONS',JSON.stringify(rows))
    }
  }
})

function suspend(v,at){
  const hold=Promise.withResolvers(),ready=Promise.withResolvers()
  v.hook=phase=>{if(phase===at){ready.resolve();return hold.promise}}
  return {ready:ready.promise,release:hold.resolve}
}
test('E.2-C old owner cannot replace a new stage across any rotation boundary',async()=>{
  for(const name of ['prepare','stage','verify','publish','receipt','cleanup'])for(const side of ['before','after']){
    const {db,v,id,writer,w,other}=await fixture()
    tick(w)
    const a=suspend(v,name+':'+side)
    const old=writer.save(w).catch(()=>null)
    await a.ready
    const current=await other.takeover(id)
    const published=['receipt','cleanup'].includes(name)||name==='publish'&&side==='after'
    assert.equal(current.tick,published?203:202)
    const b=suspend(other,'verify:before')
    tick(current.world)
    const writing=current.save(current.world)
    await b.ready
    const protectedRows=new Map(db.rows)
    a.release()
    const late=await old
    if(late){
      assert.ok(late.tick===203&&published)
      assert.equal(late.cleanupPending,name+':'+side!=='cleanup:after')
    }
    await assert.rejects(writer.save(w),/Stale/)
    assert.deepEqual(db.rows,protectedRows)
    b.release()
    const result=await writing
    assert.equal(result.tick,published?204:203)
    assert.equal((await v.read(id)).raw,current.raw)
  }
})

test('E.2-C deferred receipt, same tick, queued captures and three owners',async()=>{
  const {db,v,id,writer,w,other}=await fixture()
  db.quota=60000
  const a=suspend(v,'stage:before')
  tick(w)
  const all=[writer.save(w)]
  await a.ready
  for(let i=0;i<4;i++){tick(w);all.push(writer.save(w))}
  a.release()
  const receipts=await Promise.all(all)
  assert.deepEqual(receipts.map(r=>[r.tick,r.serial]),[[203,4],[207,5],[207,5],[207,5],[207,5]])
  const next=await other.takeover(id)
  assert.equal((await next.save(w)).writes,0)
  const last=await new Vault(db).takeover(id)
  assert.equal((await last.save(w)).serial,7)
  assert.equal(inventory(db,id).unused,0)
  for(const stale of [writer,next])await assert.rejects(stale.save(w),/Stale/)
})

test('E.2-C a changed root or unexpected key invalidates the planned transaction',async()=>{
  for(const mutate of [(db,id)=>db.rows.set(id+'/root/0','{'),(db,id)=>db.rows.set(id+'/extra','keep')]){
    const {db,v,id,w,writer}=await fixture()
    tick(w)
    const a=suspend(v,'stage:before')
    const pending=writer.save(w)
    await a.ready
    mutate(db,id)
    const changed=new Map(db.rows)
    a.release()
    await assert.rejects(pending,/Stale/)
    assert.deepEqual(db.rows,changed)
  }
})
