import test from 'node:test'
import assert from 'node:assert/strict'
import {Vault} from '../../src/persistence/vault.ts'
import {MemoryStore} from '../../src/persistence/database.ts'
import {encode,digest,lengthOf} from '../../src/persistence/codec.ts'
import {tick} from '../../src/engine.ts'
import {basin} from './world.mjs'
import {faultMatrix} from './faults.mjs'

async function setup(){
  const db=new MemoryStore(),v=new Vault(db),w=basin(1).w
  while(w.tick<200)tick(w)
  const raw=await encode(w),s=await (await v.preview(raw)).confirm()
  return {db,v,w,s,raw,id:s.id}
}
function pause(v,name){
  const start=Promise.withResolvers(),end=Promise.withResolvers()
  v.hook=phase=>{if(phase===name){v.hook=()=>{};start.resolve();return end.promise}}
  return {entered:start.promise,resume:end.resolve}
}

test('E5 each read, write, flip, selection and cleanup interruption chooses a complete generation',async t=>{
  const matrix=await faultMatrix()
  // E.1-F preserves all independently checked responses at each fault point.
  assert.equal(matrix.length,190)
  assert.equal(await digest(JSON.stringify(matrix)),'be1b4122a81b3f126cb5a35a68d526e69a5fc9473b753a3694e6c96086551cdc')
  for(const mode of ['save','import']){
    const cases=matrix.filter(r=>r.mode===mode)
    assert.ok(cases.length>40)
    t.diagnostic(mode+' faults '+cases.length+', previous '+cases.filter(r=>r.recovered==='previous').length)
  }
})

test('E5 preview cannot mutate the staged bytes and two imports have independent writers',async()=>{
  const {db,v,s,id,raw}=await setup()
  const previous=new Map(db.rows),abort=new AbortController()
  await assert.rejects(v.preview(raw.slice(0,-1)))
  const discarded=await v.preview(raw,{signal:abort.signal})
  abort.abort()
  await assert.rejects(discarded.confirm(),{name:'AbortError'})
  assert.deepEqual(db.rows,previous)
  const a=await v.preview(raw),b=await v.preview(raw)
  tick(a.world)
  const stop=pause(v,'publish:before')
  const early=a.confirm()
  await stop.entered
  const latest=await b.confirm()
  stop.resume()
  const other=await early
  assert.equal(other.selected,false)
  assert.equal(await v.selected(),latest.id)
  assert.equal(new Set([id,other.id,latest.id]).size,3)
  for(const writer of [s,latest,other]){
    assert.equal(writer.tick,200)
    assert.equal(writer.world.tick,200)
    assert.equal(writer.raw,raw)
    tick(writer.world)
    await writer.save(writer.world)
    assert.equal((await v.read(writer.id)).tick,201)
  }
  await assert.rejects(b.confirm(),/already confirmed/)
})

test('E5 concurrent captures serialize, coalesce pending saves and advance equal-tick serials',async()=>{
  const {v,w,s}=await setup()
  const stop=pause(v,'verify:before')
  tick(w)
  const a=s.save(w)
  await stop.entered
  tick(w)
  const b=s.save(w)
  tick(w)
  const c=s.save(w)
  tick(w)
  stop.resume()
  const receipts=await Promise.all([a,b,c])
  assert.deepEqual(receipts.map(r=>[r.tick,r.serial]),[[201,2],[203,3],[203,3]])
  assert.equal(s.tick,203)
  const copy=await v.read(s.id)
  const same=await s.save(copy.world)
  assert.equal(same.writes,0)
  assert.equal(same.serial,4)
  assert.equal((await v.read(s.id)).serial,4)
  await assert.rejects(s.save(basin(2).w),/Wrong world/)
})

test('E5 stale suspended writer cannot publish after explicit takeover, including equal ticks',async()=>{
  const {db,v,w,s,id}=await setup()
  const stop=pause(v,'publish:before')
  tick(w)
  const old=s.save(w)
  await stop.entered
  const t=await new Vault(db).takeover(id)
  assert.equal(t.serial,1)
  await t.save(t.world)
  stop.resume()
  await assert.rejects(old,/Stale/)
  await assert.rejects(s.save(w),/Stale/)
  assert.equal((await v.read(id)).tick,200)
  assert.equal((await v.read(id)).serial,2)
})

test('E5 delayed cleanup cannot collect a new writer’s staging work',async()=>{
  const {db,v,w,s,id}=await setup()
  const stop=pause(v,'cleanup:before')
  tick(w)
  const old=s.save(w)
  await stop.entered
  const other=new Vault(db),t=await other.takeover(id)
  const hold=pause(other,'verify:before')
  tick(w)
  const candidate=t.save(w)
  await hold.entered
  stop.resume()
  assert.equal((await old).cleanupPending,true)
  hold.resume()
  assert.equal((await candidate).tick,202)
  assert.equal((await v.read(id)).raw,await encode(w))
})

test('E5 a missing staged body aborts, damaged latest falls back and a valid slot survives repair',async()=>{
  const {db,v,w,s,id,raw}=await setup()
  v.hook=phase=>{
    if(phase==='verify:before'){
      const stage=JSON.parse(db.rows.get(id+'/stage'))
      db.rows.delete(stage.refs[0])
    }
  }
  tick(w)
  await assert.rejects(s.save(w),/Incomplete staging/)
  assert.equal((await v.read(id)).raw,raw)
  v.hook=()=>{}
  await s.save(w)
  db.rows.delete(JSON.parse(db.rows.get(id+'/root/0')).refs[0])
  const recovered=await v.takeover(id)
  assert.equal(recovered.source,'fallback')
  assert.equal(recovered.raw,raw)
  tick(w)
  assert.equal((await recovered.save(w)).serial,3)
  assert.equal((await v.read(id)).tick,202)
  db.rows.delete(id+'/root/0')
  assert.equal((await v.read(id)).raw,raw)
  db.rows.set(id+'/root/1','damaged')
  const before=new Map(db.rows)
  await assert.rejects(v.takeover(id),/No complete/)
  assert.deepEqual(db.rows,before)
})

test('E5 a valid checksum cannot override game validation or authorize a downgrade',async()=>{
  const {db,v,w,s,id,raw}=await setup()
  tick(w)
  await s.save(w)
  const key=id+'/root/0'
  const {hash,...root}=JSON.parse(db.rows.get(key))
  const body=root.refs[0],world=JSON.parse(db.rows.get(body))
  world.heroes[0].x=-1
  const bad=JSON.stringify(world)
  db.rows.set(body,bad)
  Object.assign(root.manifest.files[0],{hash:await digest(bad),bytes:lengthOf(bad)})
  async function reseal(){
    root.checksum=await digest(JSON.stringify(root.manifest))
    db.rows.set(key,JSON.stringify({...root,hash:await digest(JSON.stringify(root))}))
  }
  await reseal()
  const fallback=await v.read(id)
  assert.equal(fallback.raw,raw)
  assert.equal(fallback.source,'fallback')
  root.manifest.version=999
  await reseal()
  const before=new Map(db.rows)
  await assert.rejects(v.takeover(id),{name:'NotSupportedError'})
  assert.deepEqual(db.rows,before)
})

test('E5 read errors and observer cancellation never fall back, rewrite or compact',async()=>{
  const {db,v,w,s,id}=await setup()
  tick(w)
  await s.save(w)
  const before=new Map(db.rows)
  db.fault=(event,key)=>{if(key===id+'/root/0'&&event==='read:after')throw Error('temporary read failure')}
  await assert.rejects(v.takeover(id),/temporary/)
  db.fault=undefined
  await assert.rejects(v.read(id,{progress(){throw Error('UI detached')}}),/UI detached/)
  const abort=new AbortController()
  await assert.rejects(v.takeover(id,{signal:abort.signal,progress(){abort.abort()}}),{name:'AbortError'})
  assert.deepEqual(db.rows,before)
})

test('E5 exact quota admission, one byte short preserves prior copy and exportability',async()=>{
  const base=await setup()
  tick(base.w)
  await base.s.save(base.w)
  const peak=base.db.peak
  for(const extra of [0,-1]){
    const {db,v,w,s,id,raw}=await setup()
    db.quota=peak+extra
    tick(w)
    if(!extra){
      await s.save(w)
      assert.equal((await v.read(id)).tick,201)
    }else{
      await assert.rejects(s.save(w),{name:'QuotaExceededError'})
      assert.equal((await v.read(id)).raw,raw)
      assert.equal((await v.preview(await encode(w))).tick,201)
      db.quota=Infinity
      assert.equal((await s.save(w)).tick,201)
    }
  }
})

test('E5 damaged sparse terrain body falls back without touching the other instance',async()=>{
  const {editSurface}=await import('../../src/persistence/surface.ts')
  const {db,v,w,s,id,raw}=await setup()
  const other=await (await v.preview(raw)).confirm()
  const r=w.regions.at(-1)
  const {tile}=await import('../../src/regions.ts')
  const point={x:8,y:7}
  while(tile(r,point)!=='.'){point.x++;assert.ok(point.x<r.width)}
  editSurface(w,r,[{...point,tile:':'}])
  await s.save(w)
  const root=JSON.parse(db.rows.get(id+'/root/0'))
  const idx=root.manifest.files.findIndex(d=>d.kind==='changes')
  assert.ok(idx>=0)
  db.rows.delete(root.refs[idx])
  const failover=await v.read(id)
  assert.equal(failover.source,'fallback')
  assert.equal(failover.raw,raw)
  db.rows.set(id+'/root/1',db.rows.get(other.id+'/root/1'))
  await assert.rejects(v.read(id),/No complete/)
  assert.equal((await v.read(other.id)).raw,raw)
  assert.equal(await v.selected(),other.id)
})

test('E5 cancellation at publication or selection keeps the old instance active',async()=>{
  for(const phase of ['publish:before','select:before']){
    const {v,id,raw}=await setup()
    const abort=new AbortController(),pending=await v.preview(raw,{signal:abort.signal})
    v.hook=name=>{if(phase===name)abort.abort()}
    await assert.rejects(pending.confirm(),{name:'AbortError'})
    assert.equal(await v.selected(),id)
    assert.deepEqual(await v.list(),[id])
    assert.equal((await v.read(id)).raw,raw)
  }
})

test('E5 failed cleanup is restartable, uncertain readback requires reopening before retry',async()=>{
  const {db,v,s,w,id}=await setup()
  tick(w)
  await s.save(w)
  const keys=db.rows.size
  tick(w)
  v.hook=phase=>{if(phase==='cleanup:before')throw Error('interrupted cleanup')}
  assert.ok((await s.save(w)).cleanupPending)
  assert.equal(db.rows.size,keys+1)
  v.hook=()=>{}
  tick(w)
  await s.save(w)
  assert.equal(db.rows.size,keys)
  v.hook=phase=>{if(phase==='receipt:before')throw Error('transient read error')}
  tick(w)
  await assert.rejects(s.save(w),/transient/)
  assert.equal(s.tick,w.tick-1)
  v.hook=()=>{}
  await assert.rejects(s.save(w),/Stale/)
  const next=await v.takeover(id)
  assert.equal(next.tick,w.tick)
  tick(w)
  await next.save(w)
  assert.equal(db.rows.size,keys)
})

import {probe} from '../../src/persistence/vault.ts'
test('E5 extended future headers survive even if a body is missing',async()=>{
  for(const edit of [m=>Object.assign(m,{version:2,newField:true}),
    m=>Object.assign(m.files[0],{revision:2,newField:true}),m=>m.schemas.geography++]){
    const {s,v,db,w,id}=await setup()
    tick(w)
    await s.save(w)
    const key=id+'/root/0',{hash,...root}=JSON.parse(db.rows.get(key))
    edit(root.manifest)
    root.checksum=await digest(JSON.stringify(root.manifest))
    db.rows.set(key,JSON.stringify({...root,hash:await digest(JSON.stringify(root))}))
    db.rows.delete(root.refs[0])
    const prior=new Map(db.rows)
    await assert.rejects(v.takeover(id),{name:'NotSupportedError'})
    assert.deepEqual(db.rows,prior)
  }
})

test('E5 repeated aborts keep at most one failed stage, interrupted imports leave no lost copy',async()=>{
  const {s,v,db,w,id,raw}=await setup()
  const keys=[...db.rows.keys()]
  for(const fault of ['publish:before','select:before']){
    v.hook=phase=>{if(phase===fault)throw new DOMException('Quota','QuotaExceededError')}
    await assert.rejects((await v.preview(raw)).confirm(),{name:'QuotaExceededError'})
    assert.deepEqual([...db.rows.keys()],keys)
    assert.equal(await v.selected(),id)
  }
  v.hook=phase=>{if(phase==='verify:before')throw Error('interrupted')}
  for(let i=0;i<5;i++){
    tick(w)
    await assert.rejects(s.save(w),/interrupted/)
    assert.equal(db.rows.size,keys.length+2)
    assert.equal((await v.read(id)).raw,raw)
  }
  v.hook=()=>{}
  await s.save(w)
  assert.equal((await v.read(id)).tick,205)
  db.quota=db.bytes()
  const view=await probe(db)
  assert.ok(!view.writable)
  assert.equal((await view.read(id)).tick,205)
  await assert.rejects(view.takeover(id),/read only/)
})

test('E.1-F takeover at all 12 save boundaries while repairing the older copy',async t=>{
  for(const phase of ['prepare','stage','verify','publish','receipt','cleanup'])for(const side of ['before','after']){
    const {db,v,s,w,id}=await setup()
    tick(w)
    await s.save(w)
    db.rows.delete(JSON.parse(db.rows.get(id+'/root/1')).refs[0])
    const stop=pause(v,phase+':'+side)
    tick(w)
    const old=s.save(w).then(r=>r.tick,()=>false)
    await stop.entered
    const next=new Vault(db)
    try{
      const writer=await next.takeover(id)
      const published=phase==='publish'?side==='after':['receipt','cleanup'].includes(phase)
      assert.equal(writer.tick,published?202:201)
      for(let n=0;n<16;n++)tick(writer.world)
      await writer.save(writer.world)
      const rows=new Map(db.rows)
      stop.resume()
      const ack=await old
      if(ack)assert.equal(ack,202)
      await assert.rejects(s.save(w),/Stale/)
      assert.deepEqual(db.rows,rows)
      assert.equal((await v.read(id)).raw,await encode(writer.world))
      t.diagnostic(phase+':'+side+' resumed at '+writer.tick)
    }finally{stop.resume()}
  }
})
