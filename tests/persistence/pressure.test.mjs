import assert from 'node:assert/strict'
import test from 'node:test'
import {Vault} from '../../src/persistence/vault.ts'
import {MemoryStore} from '../../src/persistence/database.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import {tick} from '../../src/engine.ts'
import {editSurface} from '../../src/persistence/surface.ts'
import {tile} from '../../src/regions.ts'
import {fixture,inventory} from './rotation.mjs'

function surfaces(w){
  const r=w.regions.at(-1),edits=[]
  for(let y=7;y<100;y+=32)for(let x=2;x<110;x+=32){
    if(tile(r,{x,y})==='.')edits.push({x,y,tile:':'})
  }
  assert.ok(edits.length>1)
  editSurface(w,r,edits)
}

test('E.2-D exact quota boundaries, genuine shortage and portable continuation',async t=>{
  const matrix=[]
  for(const kind of ['same','world','surfaces'])for(const debris of ['none','one','many','damaged']){
    const {db,id,w}=await fixture(1,debris==='none'?'normal':'cleanup:before')
    if(debris==='many'){
      const old=db.rows.get(JSON.parse(db.rows.get(id+'/root/0')).refs[0])
      for(let i=0;i<6;i++)db.rows.set(id+'/body/'+crypto.randomUUID(),old)
    }
    const eligible=debris==='damaged'?0:inventory(db,id).extraBytes
    if(debris==='damaged')db.rows.set(id+'/root/0','{')
    const start=db.bytes(),initial=new Map(db.rows)
    if(kind!=='same')tick(w)
    if(kind==='surfaces')surfaces(w)
    const raw=await encode(w)
    async function trial(limit,short=false){
      db.rows=new Map(initial);db.quota=Infinity
      const v=new Vault(db),s=await v.takeover(id),prior=s.raw
      let attempts=0,maintenance=0
      v.hook=phase=>{
        if(phase==='stage:before')attempts++
        if(phase==='reclaim:before')maintenance++
      }
      db.peak=0;db.quota=limit
      if(short){
        await assert.rejects(s.save(w),{name:'QuotaExceededError'})
        assert.equal((await v.read(id)).raw,prior)
        assert.equal(s.tick,202)
        if(!eligible)assert.equal(db.bytes(),start)
        const independent=new Vault(new MemoryStore())
        const copy=await (await independent.preview(raw)).confirm()
        assert.equal(copy.raw,raw)
        const live=await decode(raw)
        assert.deepEqual(tick(live),tick(copy.world))
        assert.equal(await encode(copy.world),await encode(live))
      }else{
        const r=await s.save(w)
        assert.equal(r.tick,w.tick)
        assert.equal((await v.read(id)).raw,raw)
      }
      assert.equal(attempts,short&&eligible?2:1)
      assert.equal(maintenance,attempts-1)
      const result={kind,debris,start,eligible,limit,peak:db.peak,attempts,maintenance,verified:s.tick,
        serial:s.serial,keys:db.rows.size,retained:db.bytes(),short}
      if(short){
        db.quota=Infinity
        assert.equal((await s.save(w)).serial,4)
        assert.equal((await v.read(id)).raw,raw)
      }
      return result
    }
    const {peak}=await trial(Infinity)
    for(const delta of [-1,0,1])matrix.push({...await trial(peak+delta,delta<0),required:peak})
  }
  assert.equal(matrix.length,36)
  t.diagnostic('QUOTA_MATRIX '+JSON.stringify(matrix))
})

test('E.2-D confirmed abort retries the frozen packet once, including coalesced writes',async()=>{
  const {db,v,w,writer,id}=await fixture()
  tick(w)
  const first=await encode(w)
  let stages=0,restored,queued
  v.hook=async phase=>{
    if(phase==='stage:before'&&++stages===1)db.quota=1
    if(phase==='recheck:before'){db.quota=60000;tick(w);queued=writer.save(w)}
    if(phase==='reclaim:after')assert.equal(inventory(db,id).unused,0)
    if(phase==='receipt:after'&&!restored)restored=(await v.read(id)).raw
  }
  const pending=writer.save(w)
  assert.equal((await pending).tick,203)
  assert.equal(stages,2)
  assert.equal(w.tick,204)
  assert.equal(restored,first)
  assert.equal((await queued).tick,204)
  assert.equal(stages,3)
  assert.equal(writer.raw,await encode(w))
})

test('E.2-D takeover at every maintenance boundary preserves the other writer’s stage',async()=>{
  for(const phase of ['recheck:before','recheck:after','reclaim:before','reclaim:after','prepare:before','prepare:after','stage:before']){
    const {db,v,w,writer,id,other}=await fixture()
    let retry=false,staged
    tick(w)
    v.hook=async p=>{
      if(!retry&&p==='stage:before')db.quota=1
      if(p==='recheck:before'){retry=true;db.quota=Infinity}
      if(!retry||phase!==p)return
      const newer=await other.takeover(id)
      tick(newer.world);tick(newer.world)
      other.hook=name=>{if(name==='verify:before')throw Error('held')}
      await assert.rejects(newer.save(newer.world),/held/)
      staged=new Map(db.rows)
    }
    await assert.rejects(writer.save(w),/Stale/)
    assert.deepEqual(db.rows,staged)
    assert.equal((await v.read(id)).tick,202)
  }
})

test('E.2-D interruption around every primitive during quota recovery retains both verified worlds',async t=>{
  const {db,id,w,prior}=await fixture()
  const initial=db.rows,original=await encode(w)
  tick(w)
  async function run(at){
    db.rows=new Map(initial);db.quota=Infinity
    const v=new Vault(db),s=await v.takeover(id)
    let current='',attempts=0,marked=false,active=false
    const steps=[]
    const visit=op=>{
      steps.push(op)
      if(steps.length===at)throw Error('interrupt')
    }
    v.hook=p=>{
      current=p
      if(p==='stage:before'&&++attempts===1){active=true;db.quota=1}
      if(p==='recheck:before')db.quota=60000
      if(active)visit(p)
      if(p==='stage:after'){active=false;marked=true}
    }
    db.fault=(op,key)=>{if(active)visit(current+' '+op+' '+key.split('/')[1])}
    if(at)await assert.rejects(s.save(w),/interrupt/)
    else await s.save(w)
    db.fault=undefined
    assert.ok(attempts<=2)
    if(at){
      for(const cut of [0,1]){
        const d=new MemoryStore()
        d.rows=new Map(db.rows)
        d.rows.delete(id+'/root/'+cut)
        assert.equal((await new Vault(d).read(id)).raw,cut?prior:original)
      }
    }else assert.ok(marked)
    return steps
  }
  const steps=await run(0)
  for(const [i,op] of steps.entries())assert.equal((await run(i+1))[i],op)
  assert.ok(steps.includes('reclaim:after')&&steps.includes('stage:after'))
  t.diagnostic('RETRY_FAULTS '+JSON.stringify(steps))
})

test('E.2-D uncertain completion never restages and a lost publication reply is read back',async()=>{
  for(const stop of ['stage:after','publish:after','receipt:after']){
    const {id,w,writer,v,db}=await fixture()
    let attempts=0
    v.hook=p=>{
      if(p==='stage:before')attempts++
      if(p===stop)throw new DOMException('Ambiguous completion','QuotaExceededError')
    }
    tick(w)
    if(stop==='publish:after')assert.equal((await writer.save(w)).tick,203)
    else await assert.rejects(writer.save(w),{name:'QuotaExceededError'})
    assert.equal(attempts,1)
    const recovered=await new Vault(db).takeover(id)
    assert.equal(recovered.tick,stop==='stage:after'?202:203)
    assert.equal(recovered.serial,stop==='stage:after'?3:4)
  }
})

test('E.2-F IndexedDB preallocation cleanup fences every boundary before first stage',async()=>{
  for(const stop of ['recheck:before','recheck:after','reclaim:before','reclaim:after','prepare:before','stage:before','none']){
    const {db,id,v,writer,w,prior,other}=await fixture()
    db.separateReclaim=true
    const committed=writer.raw,before=new Map(db.rows)
    tick(w)
    const raw=await encode(w)
    let second=false,held,stages=0
    v.hook=async p=>{
      if(p==='stage:before')stages++
      if(p==='reclaim:after')second=true
      if(p===stop&&(p!=='prepare:before'||second)){
        const newer=await other.takeover(id)
        tick(newer.world)
        other.hook=name=>{if(name==='verify:before')throw Error('held')}
        await assert.rejects(newer.save(newer.world),/held/)
        held=new Map(db.rows)
      }
    }
    if(stop==='none'){
      const done=await writer.save(w)
      assert.equal(done.tick,203)
      assert.ok(second&&stages===1)
      assert.equal((await v.read(id)).raw,raw)
      assert.equal(inventory(db,id).unused,0)
    }else{
      await assert.rejects(writer.save(w),/Stale/)
      assert.deepEqual(db.rows,held)
      assert.equal((await v.read(id)).raw,committed)
      for(const i of [0,1]){
        const key=id+'/root/'+i
        assert.equal(db.rows.get(key),before.get(key))
        db.rows.delete(key)
        assert.equal((await v.read(id)).raw,i?prior:committed)
        db.rows.set(key,before.get(key))
      }
    }
  }
})
