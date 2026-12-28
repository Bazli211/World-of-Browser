import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {engine,fixtures,sha} from './control.mjs'
import {legacy,historical} from './compare.mjs'
import {rewrite} from '../persistence/mutate.mjs'
import {Vault} from '../../src/persistence/vault.ts'
import {MemoryStore} from '../../src/persistence/database.ts'
import {openVault} from '../../host/large/vault.mjs'

const root=process.env.WOB_ACCEPTED||'.accepted'
const previous=p=>import(pathToFileURL(resolve(root,p)))
const old=await engine(root),now=await engine('.'),read=p=>readFileSync(p,'utf8')
const dir=process.env.WOB_COMPARE||mkdtempSync(join(tmpdir(),'wob-transfer-'))
const rows=await fixtures(root,dir),file=name=>join(dir,name+'.json'),source=name=>read(file(name))
test.after(()=>{if(!process.env.WOB_COMPARE)rmSync(dir,{recursive:true,force:true})})
test('Frozen G.2 budgets and new offline distribution ceilings',()=>{
  for(const [name,bytes,hash,limit,review] of [
    ['index.html',191422,'fcf8e627dc56e8b901ae89dcbbe6017c33e25d61ec6bfc5377c84c7dad9c0524',204800,4096],
    ['Standard.html',293111,'4001040d5ab9e7b8b187e433069e5bee2bd52f16f2b190008e3980d698247257',512000,8192]]){
    const original=readFileSync(join(root,name)),size=readFileSync(name).length
    assert.equal(sha(original),hash)
    assert.equal(original.length,bytes)
    assert(bytes<=293477&&size<=limit)
    console.log('FORGE_SIZE',{name,bytes,size,limit,review:size-bytes>review})
  }
})
test('Real writers, all heroes, two re-exports and one-way compatibility',async()=>{
  for(const row of rows){
    const raw=source(row.name)
    let after=raw
    for(let i=0;i<3;i++){
      const w=row.generated?await now.decode(after):now.storage.decode(after)
      assert.equal(w.v,4)
      const expected=row.generated?await old.decode(raw):old.storage.decode(raw)
      assert.equal(JSON.stringify(legacy(w)),JSON.stringify(expected))
      const next=row.generated?await now.encode(w):JSON.stringify(w)
      if(i)assert.equal(next,after)
      after=next
    }
    if(row.generated){
      assert.equal(historical(after),raw)
      await assert.rejects(old.decode(after),{name:'NotSupportedError'})
    }else assert.throws(()=>old.storage.decode(after))
    writeFileSync(file('after-'+row.name),after)
    assert.equal(sha(source(row.name)),row.sha)
    console.log('TRANSFER',row.name,row.tick,row.bytes,Buffer.byteLength(after),sha(after))
  }
})
test('Malformed last hero, ambiguous or future schema fails before publication',async()=>{
  const db=new MemoryStore(),v=new Vault(db)
  for(const key of ['blade','reinforcement']){
    const classic=source((key==='blade'?'':'after-')+'roster')
    const raw=source((key==='blade'?'':'after-')+'seats-1')
    for(const bad of [null,undefined,-1,4,1.25,'1',false,'both']){
      function edit(w){
        const h=w.heroes.at(-1)
        if(bad==='both')h[key==='blade'?'reinforcement':'blade']=h[key]
        else h[key]=bad
      }
      const a=JSON.parse(classic)
      edit(a)
      assert.throws(()=>now.storage.decode(JSON.stringify(a)))
      const corrupt=await rewrite(raw,edit)
      await assert.rejects(v.preview(corrupt))
      if(bad==='both')writeFileSync(file('reject-'+key),corrupt)
    }
    await assert.rejects(v.preview(await rewrite(raw,w=>w.v=7-w.v)))
    await assert.rejects(v.preview(await rewrite(raw,(w,m,p)=>p.schemas.simulation=5)),{name:'NotSupportedError'})
  }
  assert.equal(db.rows.size,0)
  for(const key of ['blade','reinforcement']){
    const v1=JSON.parse(source('vale-v1'))
    v1.heroes[0][key]=3
    assert.throws(()=>now.storage.decode(JSON.stringify(v1)))
  }
})
test('Browser storage retains rollback bytes and fences old instances',async()=>{
  const data=new Map(),s={getItem:k=>data.get(k)??null,setItem:(k,x)=>data.set(k,x)}
  const copy=source('rank-1')
  old.storage.save(s,old.storage.decode(copy))
  old.storage.save(s,old.storage.decode(copy))
  const orig=new Map(data),fresh=now.storage.load(s)
  for(let i=0;i<4;i++)now.storage.save(s,fresh.w,copy)
  for(const [k,val] of orig)assert.equal(s.getItem(k),val)
  assert.equal(old.storage.load(s).source,copy)
  data.set(now.storage.slots[1],JSON.stringify({rev:5,world:JSON.stringify({...fresh.w,v:5})}))
  assert.throws(()=>now.storage.save(s,fresh.w),{name:'NotSupportedError'})
  const db=new MemoryStore(),{Vault:Prior}=await previous('src/persistence/vault.ts')
  const prior=new Prior(db),v=new Vault(db),raw=source('seats-2')
  const {id}=await (await prior.preview(raw)).confirm()
  const snapshot=new Map(db.rows),result=await v.read(id)
  assert(result.upgrade)
  assert.equal(historical(result.raw),raw)
  await assert.rejects(v.takeover(id))
  assert.deepEqual(db.rows,snapshot)
  const next=await (await v.preview(result.raw)).confirm()
  assert.notEqual(next.id,id)
  assert.equal((await prior.read(id)).raw,raw)
  assert.equal((await v.read(next.id)).raw,result.raw)
})
test('Two-generation room backup survives interrupted publication and restores under old host',async()=>{
  const prior=await previous('host/large/vault.mjs'),path=join(dir,'original-room'),options={standard:true}
  const first=await prior.openVault(path,{...options,restore:file('seats-1'),approve:()=>true})
  await first.close()
  const files=[0,1].map(n=>'generation-'+n+'.json')
  const saved=files.map(f=>read(join(path,f)))
  await assert.rejects(openVault(path,{...options,hook:phase=>{if(phase==='archived')throw Error('cut')}}),/cut/)
  assert.deepEqual(files.map(f=>read(join(path,f))),saved)
  const v=await openVault(path,options)
  assert.equal(v.room.w.heroes[0].reinforcement,1)
  await v.close(false)
  // Only generation 3 is new. Damage it and force a second migration of 2.
  writeFileSync(join(path,files[1]),'interrupted')
  const retry=await openVault(path,options)
  assert.equal(await now.encode(retry.room.w),await now.encode(v.room.w))
  await retry.close()
  const archive=join(path,'before-v4')
  assert.deepEqual(files.map(f=>read(join(archive,f))),saved)
  const restored=await prior.openVault(archive,options)
  assert.equal(await old.encode(restored.room.w),source('seats-1'))
  await restored.close(false)
})
test('All affinities and ranks preserve ordered field, bolt, Burst and arena effects',()=>{
  let strikes=0
  for(let rank=0;rank<=3;rank++)for(let element=0;element<4;element++){
    const w=old.createWorld(2026,'Rowan',0,element),[h,rival]=w.heroes,r=w.regions[0]
    h.ore=12
    for(let i=0;i<rank;i++)assert(old.command(w,h,'forge'))
    Object.assign(r.beasts[0],{x:10,y:10})
    for(const b of r.beasts.slice(1))Object.assign(b,{spawn:50,hp:0})
    r.beasts[0].move=30
    let copy=now.storage.decode(JSON.stringify(w))
    function step(input){
      const fx=old.tick(w,input)
      assert.deepEqual(now.tick(copy,input),fx)
      assert.deepEqual(legacy(copy),w)
    }
    step({attack:true})
    assert(r.bolts.some(b=>b.owner===h.id))
    if(rank<3){
      assert(old.command(w,h,'forge'))
      assert(now.command(copy,now.player(copy),'forge:'+rank))
    }
    const hit=r.beasts[0].hp
    for(let i=0;i<6;i++)step({})
    if(r.beasts[0].hp<hit)strikes++
    for(const a of [r.beasts[1],r.beasts[2]])Object.assign(a,{x:6,y:a===r.beasts[1]?10:11,spawn:0,hp:12})
    copy=now.storage.decode(JSON.stringify(w))
    step({burst:true})
    for(const a of [h,rival])Object.assign(a,{level:12,points:11})
    assert(old.trial(w,rival)&&old.trial(w,h))
    assert(w.duels.length)
    copy=now.storage.decode(JSON.stringify(w))
    for(let i=0;i<245;i++){
      step({attack:true,burst:true})
      if(i===8)copy=now.storage.decode(JSON.stringify(copy))
    }
  }
  assert.equal(strikes,16)
  console.log('IMPACTS',strikes,'of 16 launches')
})
