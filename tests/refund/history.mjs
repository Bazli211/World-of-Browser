// Explicitly run against the pinned F06 engine, never a candidate expectation.
import assert from 'node:assert/strict'
import {engine,hash,setup,advance,spells} from './stage.mjs'
const m=await engine(process.argv[2]||'.f06')
const pins=[
  ['950e175b5f86f4fe1c87454fa2c5afe75b318a78dd6715a1818c8340088635e6','657ec31043dafa25eec7ed6dbdc7e6a5fddbd8c05f92e624555af71202d14c23'],
  ['1c414c5d47acce44f447759055f77b4d3ca63852a02f428bb634b0ed39b5a906','d272b2752eede723446ef3b7b6cacbded2cc670b861a7017c26ede0df3c91f04']
]
for(const [i,spell] of spells.entries()){
  const start=await m.encode(setup(m,spell))
  const before=await m.encode(advance(m,await m.decode(start),23,spell))
  assert.deepEqual([hash(start),hash(before)],pins[i])
  assert.equal(await m.encode(await m.decode(before)),before)
  for(const cut of [24,25,26,27]){
    const db=new m.MemoryStore(),v=new m.Vault(db),a=await(await v.preview(before)).confirm()
    const w=await m.decode(before),effects=[]
    while(w.tick<cut)effects.push(m.tick(w))
    const {soul,mastery}=w.heroes[0],blocked=cut<27
    assert.equal(soul.channel,blocked?58:61)
    if(blocked){
      await assert.rejects(m.encode(w),/Invalid or incompatible world/)
      await assert.rejects(a.save(w),/Invalid or incompatible world/)
    }else await a.save(w)
    const {raw}=await new m.Vault(db).read(a.id)
    assert.equal(raw,blocked?before:await m.encode(w))
    console.log(JSON.stringify({spell,cut,clock:w.regions[0].clock,blocked,reopened:(await m.decode(raw)).tick,soul,mastery,marks:w.regions[0].residue,effects}))
  }
}
