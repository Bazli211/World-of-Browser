import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fixture,cross,solo} from './handoff.mjs'
import {openVault} from '../../host/large/vault.mjs'
import {tick} from '../../src/engine.ts'
import {encode,decode} from '../../src/persistence/codec.ts'

async function check(t,w,stay,manual){
  const raw=await encode(w),{root,dir,options}=await fixture(t,raw)
  let v=await openVault(dir,options)
  try{
    assert.equal(v.room.w.heroes[3].trip,undefined)
    const {arrived,deadline}=await cross(v,{stay,manual})
    const expected=manual?(stay?w.tick+5:arrived):deadline
    assert.equal(v.room.w.tick,expected)
    if(!manual)assert.equal(v.room.durable,deadline)
    assert.ok(!v.room.pause)
    assert.ok(await v.save())
    const file=join(root,'export.json')
    await v.exportTo(file)
    const snapshot=await readFile(file,'utf8')
    assert.equal((await decode(snapshot)).tick,expected)
    assert.equal(snapshot===await encode(v.room.w),true)
    assert.equal(await readFile(options.restore,'utf8')===raw,true)
    assert.ok(await v.close())
    v=await openVault(dir,{standard:true})
    assert.equal(v.room.durable,expected)
    assert.equal(await encode(v.room.w)===snapshot,true)
    console.log('G1_SAVE',JSON.stringify({size:w.regions[1].width,seed:w.seed,phase:w.heroes[3].trip?.phase??'before',
      manual,stay,start:w.tick,arrived,reopened:expected}))
    return arrived
  }finally{await v.close(false)}
}

for(const [size,back,arrival] of [[128,423,445],[256,1509,1515],[1000,5400,5404]]){
  test('G.1-D manual, scheduled, idle and crossing saves on size '+size,async t=>{
    let manual=0,scheduled=0
    for(const seed of size===1000?[1,21]:[1,7,21,42]){
      const w=solo(size,seed),h=w.heroes[3]
      while(w.tick<4000&&h.regionId!==w.regions[1].id)tick(w)
      assert.equal(h.regionId,w.regions[1].id)
      assert.ok(!h.trip)
      await check(t,w,false,true);manual++
      while(w.tick<4000&&!h.trip)tick(w)
      assert.equal(h.trip?.phase,'out')
      for(const stay of [true,false]){
        await check(t,w,stay,true);manual++
      }
      if(seed!==1)continue
      for(const [at,phase,expected] of [[282,'out',286],[back,'back',arrival]]){
        while(w.tick<at)tick(w)
        assert.equal(w.tick,at)
        assert.equal(h.trip?.phase,phase)
        await check(t,w,true,false)
        assert.equal(await check(t,w,false,false),expected)
        scheduled+=2
      }
    }
    assert.deepEqual([manual,scheduled],[size===1000?6:12,4])
  })
}

test('G.1-D a genuine disk failure after crossing allows export, retry and restart',async t=>{
  const {root,dir,options}=await fixture(t)
  let full=false
  let v=await openVault(dir,{...options,hook:phase=>{
    if(full&&phase==='written')throw Object.assign(Error('No space'),{code:'ENOSPC'})
  }})
  try{
    full=true
    await cross(v)
    assert.match(v.room.pause,/Save paused/)
    assert.equal(v.room.durable,282)
    assert.equal(v.step(),false)
    const file=join(root,'rescue.json')
    await v.exportTo(file)
    const raw=await readFile(file,'utf8')
    assert.equal((await decode(raw)).tick,300)
    full=false
    assert.ok(await v.save())
    assert.ok(!v.room.pause)
    await v.close(false)
    v=await openVault(dir,{standard:true})
    assert.equal(v.room.durable,300)
    assert.equal(await encode(v.room.w)===raw,true)
  }finally{await v.close(false)}
})
