// Recreate the independent saves with the accepted writer. Do not regenerate
// the digests when the decision policy changes.
import assert from 'node:assert/strict'
import {engine,hash,input,setup,spells} from '../refund/stage.mjs'
import {rewrite} from '../persistence/mutate.mjs'
const parent=await engine(process.argv[2]||'.accepted'),old=await engine(process.argv[3]||'.f06'),m=await engine()
const pins={
  kindle:['c3d177be2fa7beec9fc88be5f26710cabb0a301234dc2c77236dbbb26f1021cc',
    '657ec31043dafa25eec7ed6dbdc7e6a5fddbd8c05f92e624555af71202d14c23',
    'a33806d628655f91fc0f91853b9c3901f1068d3b44dcbc471426f2f9fd2b85de'],
  brand:['570f76049a3202edeeedfb2add1d7d0a55ddc79f227dc022bbf42075c30f11cc',
    'd272b2752eede723446ef3b7b6cacbded2cc670b861a7017c26ede0df3c91f04',
    '23a6dc8a6c3c869c7d49acab4d115b6978ffcae3c51f3f59b57f6bfa2d6c60e7']
}
for(const spell of spells)for(const start of [20,21]){
  const ref=await parent.decode(await parent.encode(setup(parent,spell,'adjacent')))
  for(let i=12;i<=23;i++){
    if(i===15||start===20&&i===21)assert(parent.switchHero(ref,{id:4},'auto'))
    if(start===20&&i===20)assert(parent.switchHero(ref,{id:1},'auto'))
    parent.tick(ref,i===12?input(spell):start===20&&i===20?{slot:0,expected:'wob.runes:ashwake',aim:{dir:2}}:{})
  }
  const raw=await parent.encode(ref),w=await m.decode(raw)
  assert.equal(hash(raw),pins[spell][start-20])
  assert.equal(await m.encode(w),raw)
  const db=new m.MemoryStore(),vault=new m.Vault(db),writer=await(await vault.preview(raw)).confirm()
  if(start===20){
    const bad=await rewrite(raw,(body,...rest)=>{body.tick++;rest.at(-1).tick++})
    assert.equal(hash(bad),pins[spell][2])
    const pre=structuredClone(db.rows),copy=await m.decode(raw)
    copy.tick++
    for(const op of [()=>vault.preview(bad),()=>writer.save(copy),()=>m.decode(bad),()=>m.encode(copy)]){
      await assert.rejects(op(),/Invalid or incompatible world/)
      assert.deepEqual(db.rows,pre)
    }
  }
  assert.equal(w.heroes[0].soul.pending.accepted,start)
  const cuts=[raw],events=[],states=[]
  let first=null
  for(let t=24;t<=327;t++){
    const fx=m.tick(w),previous=parent.tick(ref)
    events.push(fx)
    states.push(hash(JSON.stringify(w)))
    if(!first){
      if(JSON.stringify(ref)===JSON.stringify(w))assert.deepEqual(fx,previous)
      else{
        const h=w.heroes[0],b=w.regions[0].beasts[6]
        assert.equal(t,start===20?27:30)
        assert.equal(ref.regions[0].beasts[6].hp,5)
        assert(b.spawn&&h.kills===ref.heroes[0].kills+1&&h.cooldown===t+6)
        assert.equal(h.soul.channel,61)
        first={t,actor:h.id,target:b.id,kills:h.kills,cooldown:h.cooldown,blight:h.soul.channel}
      }
    }
    if(t<=27){
      const paid=start===21&&t<27,s=w.heroes[0].soul
      assert.equal(s.channel,paid?58:61)
      if(paid)assert.equal(s.pending.latePulse,'1.1.0')
      else assert.equal(s.pending,null)
      const save=await m.encode(w)
      if(!first)assert.equal(save,await parent.encode(ref))
      await writer.save(w)
      assert.equal((await new m.Vault(db).read(writer.id)).raw,save)
      if(paid)await assert.rejects(old.decode(save),{name:'NotSupportedError'})
      else assert.equal(await old.encode(await old.decode(save)),save)
      cuts.push(save)
    }
  }
  assert(first,'expected the new defense after settlement')
  const end=await m.encode(w)
  for(const cut of cuts){
    const copy=await m.decode(cut)
    assert.equal(await m.encode(copy),cut)
    while(copy.tick<327){
      const i=copy.tick-23
      assert.deepEqual(m.tick(copy),events[i])
      assert.equal(hash(JSON.stringify(copy)),states[i])
    }
    assert.equal(await m.encode(copy),end)
  }
  console.log(JSON.stringify({spell,start,first,cuts:cuts.map(hash),final:hash(end)}))
}
