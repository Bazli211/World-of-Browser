import assert from 'node:assert/strict'
import test from 'node:test'
import {engine,fixture,spells} from '../refund/stage.mjs'
import {hosted} from '../refund/room-stage.mjs'
const m=await engine()
for(const spell of spells)for(const opening of ['adjacent','pulse']){
  for(const delay of [null,0,24])test('Opening '+spell+' '+opening+' '+(delay===null?'solo':'room '+delay),async()=>{
    const w=delay===null?await fixture(m,spell,14,opening):await hosted(spell,delay,opening)
    const guest=delay===null?undefined:new Map([[4,{}]])
    const h=w.heroes[guest?5:0],b=w.regions[0].beasts[6],offset=delay||0
    assert.equal(b.y,opening==='pulse'?12:11)
    assert.equal(b.hp,guest?12:20)
    for(let t=15;t<=27;t++){
      m.tick(w,{},guest)
      assert.equal(w.tick,t+offset)
      if(opening==='adjacent'){
        if(t===15){
          assert.equal(b.hp,guest?0:5)
          assert.equal(h.cooldown,t+offset+6)
        }
        if(t===21)assert(b.spawn&&h.kills===1)
        continue
      }
      if(t===15)assert.equal(b.hp,guest?12:20)
      if(t===21)assert.equal(h.soul.pending?.id,'wob.runes:ashwake')
      if(t===24)assert(h.soul.pending?.latePulse)
    }
    const copy=await m.decode(await m.encode(w))
    for(let i=0;i<300;i++){
      assert.deepEqual(m.tick(copy,{},guest),m.tick(w,{},guest))
      assert.equal(JSON.stringify(copy),JSON.stringify(w))
    }
    assert.equal(await m.encode(copy),await m.encode(w))
  })
}
