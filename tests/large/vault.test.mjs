import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {mkdtemp,rm,readFile,writeFile,readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {frontier} from '../../host/large/world.mjs'
import {openVault} from '../../host/large/vault.mjs'
import {client} from './client.mjs'
import {encode} from '../../src/persistence/codec.ts'
import {direct} from './oracle.mjs'
async function temp(t){
  const dir=await mkdtemp(join(tmpdir(),'wob-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  return dir
}
const create=()=>frontier(21,128)
test('F5 process death at every publication boundary',async t=>{
  const root=await temp(t)
  for(const name of ['captured','written','flushed','verified','published','confirmed']){
    const dir=join(root,name)
    await (await openVault(dir,{create})).close(false)
    const child=spawnSync(process.execPath,['tests/large/crash.mjs',dir,name],{timeout:10000})
    assert.equal(child.signal,'SIGKILL',String(child.stderr))
    const v=await openVault(dir)
    const after=['published','confirmed'].includes(name)
    assert.equal(v.room.durable,+after)
    const w=create()
    if(after)direct(w)
    assert.equal(await encode(v.room.w),await encode(w))
    console.log('F5',name,'recovered',v.room.durable)
    await v.close()
  }
})
test('F5 single writer, coalescing, ENOSPC, separated backup and deterministic rollback',async t=>{
  const dir=await temp(t),file=join(dir,'portable.json'),writes=[]
  let full=false
  const v=await openVault(dir,{create,hook:p=>{
    if(p==='written'&&full)throw Object.assign(Error('No space'),{code:'ENOSPC'})
    if(p==='published')writes.push(p)
  }})
  await assert.rejects(openVault(dir),/busy/)
  const c=client(v.room,0),w=create()
  c.poll(0)
  for(let i=1;i<=120;i++){
    v.step(i);direct(w)
  }
  assert(await v.save())
  assert.equal(writes.length,3)
  assert.equal(v.room.durable,120)
  full=true;v.step(121);direct(w)
  assert.equal(await v.save(),false)
  assert(!v.step(122))
  const paused=c.poll(123)
  assert.equal(paused.durable,120)
  assert.equal(paused.tick,121)
  assert.match(paused.notice,/paused/)
  await v.exportTo(file)
  full=false;assert(await v.save())
  assert(!v.room.pause)
  await v.close(false)
  const restart=await openVault(dir)
  assert.equal(restart.room.id,v.room.id)
  assert.notEqual(restart.room.epoch,v.room.epoch)
  assert.throws(()=>restart.room.exchange(restart.room.seats[0],c.request(),124))
  assert.equal(await encode(restart.room.w),await encode(w))
  const copy=await openVault(join(dir,'copy'),{restore:file})
  assert.notEqual(copy.room.id,restart.room.id)
  for(const k of [restart,copy]){
    client(k.room,1)
    for(let i=0;i<100;i++)assert(k.room.step(i))
    await k.close(false)
  }
  for(let i=0;i<100;i++)direct(w)
  assert.equal(await encode(restart.room.w),await encode(w))
  assert.equal(await encode(copy.room.w),await encode(w))
  for(const n of [0,1]){
    const root=join(dir,'generation-'+n+'.json'),raw=await readFile(root,'utf8')
    for(const s of v.room.seats)assert(!raw.includes(s.token)&&!raw.includes(s.control||'impossible'))
    await writeFile(root,'{')
    if(!n){
      const rollback=await openVault(dir)
      assert.equal(rollback.room.durable,120)
      assert.match(rollback.room.notice,/rollback/)
      await rollback.close(false)
    }
  }
  await assert.rejects(openVault(dir),/No verified/)
  await assert.rejects(openVault(dir,{restore:file}),/No verified/)
  for(const n of [0,1])assert.equal(await readFile(join(dir,'generation-'+n+'.json'),'utf8'),'{')
  assert(!(await readdir(dir)).includes('.generation.tmp'))
})
test('F5 reject Classic save and changed pack revision',async t=>{
  const dir=await temp(t),restore=join(dir,'input')
  const w=create()
  await writeFile(restore,JSON.stringify(w))
  await assert.rejects(openVault(join(dir,'new'),{restore}))
  w.addons[0].version++
  await assert.rejects(async()=>{
    await writeFile(restore,await encode(w))
    await openVault(join(dir,'other'),{restore})
  })
})
