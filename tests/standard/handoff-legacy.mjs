import {legacy as asOld,historical} from '../forge/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fixture,prior,cross,arden} from './handoff.mjs'
import {openVault} from '../../host/large/vault.mjs'
import {encode,decode} from '../../src/persistence/codec.ts'
import {switchHero,tick} from '../../src/engine.ts'
import {client} from '../large/client.mjs'

const old=await prior()
const raw=historical(await arden())
const slot=(dir,n)=>readFile(join(dir,'generation-'+n+'.json'),'utf8')
const cancellations=w=>w.news.filter(e=>e.msg.includes('Arden abandoned the expedition (reclaimed)')).length

async function affected(t){
  const f=await fixture(t,raw)
  const v=await old.openVault(f.dir,f.options)
  assert.equal(v.room.w.heroes[3].trip.phase,'out')
  assert.ok(await v.close())
  const original=await slot(f.dir,0)
  const {meta,body}=JSON.parse(original)
  assert.equal(meta.generation,2)
  assert.equal(body===raw,true)
  return {...f,original,id:meta.room}
}

test('G.1-C verified old room upgrades once, crosses, restarts twice and returns to solo',async t=>{
  const {dir,id,original,root,options}=await affected(t)
  const writes=[]
  const start=()=>openVault(dir,{standard:true,hook:p=>{if(p==='confirmed')writes.push(p)}})
  let v=await start()
  try{
    assert.equal(v.room.id,id)
    assert.equal(v.room.durable,282)
    assert.equal(cancellations(v.room.w),1)
    assert.equal(v.room.w.heroes[3].trip,undefined)
    assert.equal(writes.length,1)
    assert.equal((await slot(dir,0))===original,true)
    const third=JSON.parse(await slot(dir,1))
    assert.equal(third.meta.generation,3)
    assert.equal(third.body===await encode(v.room.w),true)
    await v.close(false);v=await start()
    assert.equal(writes.length,1)
    assert.equal(cancellations(v.room.w),1)
    const c=client(v.room,1)
    client(v.room,1,1,c.control)
    // A restart must also forget both temporary controllers.
    await v.close(false);v=await start()
    assert.deepEqual(await cross(v),{arrived:286,deadline:300})
    assert.equal(v.room.durable,300)
    assert.ok(!v.room.pause)
    const saved=await encode(v.room.w)
    for(let i=0;i<2;i++){
      assert.ok(await v.close())
      v=await start()
      assert.equal(v.room.id,id)
      assert.equal(cancellations(v.room.w),1)
      assert.equal(await encode(v.room.w)===saved,true)
      assert.equal(v.room.w.heroes[3].regionId,'wob.base:vale')
    }
    const backup=join(root,'solo-again.json')
    await v.exportTo(backup)
    const copy=await decode(await readFile(backup,'utf8'))
    assert.equal(await encode(copy)===saved,true)
    assert.ok(switchHero(copy,{id:4},'auto'))
    tick(copy)
    assert.equal((await decode(await encode(copy))).heroes[3].mode,'active')
    assert.equal(cancellations(copy),1)
    assert.equal(await readFile(options.restore,'utf8')===raw,true)
    console.log('G1_LEGACY',JSON.stringify({initial:282,arrival:286,restarts:[300,300],solo:copy.tick,cancellations:1}))
  }finally{await v.close(false)}
})

for(const phase of ['captured','written','flushed','verified','published','confirmed']){
  test('G.1-C interrupted old-room repair at '+phase,async t=>{
    const {dir,original,id}=await affected(t)
    let hit=false
    await assert.rejects(openVault(dir,{standard:true,hook:p=>{
      if(p===phase){hit=true;throw Error('interrupted')}
    }}),/repair failed/)
    assert.ok(hit)
    assert.equal((await slot(dir,0))===original,true)
    const v=await openVault(dir,{standard:true})
    try{
      assert.equal(v.room.id,id)
      assert.equal(v.room.w.tick,282)
      assert.equal(cancellations(v.room.w),1)
      const recovered=JSON.parse(await slot(dir,1))
      assert.equal(recovered.meta.generation,3)
      assert.equal(recovered.body===await encode(v.room.w),true)
    }finally{await v.close(false)}
  })
}
