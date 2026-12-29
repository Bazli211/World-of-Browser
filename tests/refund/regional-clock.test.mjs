// Proposed tests/refund/regional-clock.test.mjs. Always expects the corrected behavior.
import assert from 'node:assert/strict'
import test from 'node:test'
import {engine,fixture,input,setup,spells} from './stage.mjs'
import {rewrite} from '../persistence/mutate.mjs'

const m=await engine()
const semantic=e=>e?.constructor===Error&&/Invalid or incompatible world/.test(e.message)

// Enumerate regional steps. The caster can be off screen between mandatory
// turns, while any optional tick may also be live. No production guard reused.
function possible(start,end,wanted,forceLast){
  let counts=new Set([0])
  for(let t=start+1;t<=end;t++){
    const next=[...counts].map(n=>n+1)
    counts=new Set(t%3===0||(forceLast&&t===end)?next:[...counts,...next])
  }
  return counts.has(wanted)
}

async function early(spell){
  const w=await m.decode(await m.encode(setup(m,spell,'pulse')))
  assert.equal(w.tick,11)
  for(let t=12;t<=23;t++){
    if(t===15||t===21)assert(m.switchHero(w,{id:4},'auto'))
    if(t===20)assert(m.switchHero(w,{id:1},'auto'))
    m.tick(w,t===12?input(spell):t===20?{slot:0,expected:'wob.runes:ashwake',aim:{dir:2}}:{})
  }
  return w
}

for(const spell of spells){
  test(spell+' | an Ashwake started at 21 can still be pending at 24',async()=>{
    const w=await fixture(m,spell,24)
    for(let t=24;t<=27;t++){
      const s=w.heroes[0].soul
      assert.equal(w.tick,t)
      if(t<27){
        assert.equal(s.pending.accepted,21)
        assert.equal(s.pending.latePulse,'1.1.0')
        assert.equal(s.channel,58)
      }else{
        assert.equal(s.pending,null)
        assert.equal(s.channel,61)
      }
      const raw=await m.encode(w)
      assert.equal(JSON.parse(raw).manifest.schemas.latePulse,t<27?1:undefined)
      assert.equal(await m.encode(await m.decode(raw)),raw)
      if(t<27)m.tick(w)
    }
  })

  test(spell+' | an Ashwake started at 20 must resolve at 24',async()=>{
    const w=await early(spell),raw=await m.encode(w)
    assert.equal(w.heroes[0].soul.pending.accepted,20)
    assert.equal(w.heroes[0].soul.pending.latePulse,'1.1.0')
    assert.equal(w.heroes[0].soul.channel,58)
    const inconsistent=await m.decode(raw)
    inconsistent.tick++
    // Update both representations of one logical tick. Keep checksums correct.
    const changed=await rewrite(raw,(body,...tail)=>{
      body.tick++
      tail.at(-1).tick++
    })
    const db=new m.MemoryStore(),v=new m.Vault(db)
    const writer=await(await v.preview(raw)).confirm()
    const before=structuredClone(db.rows)
    await assert.rejects(m.encode(inconsistent),semantic)
    await assert.rejects(m.decode(changed),semantic)
    await assert.rejects(v.preview(changed),semantic)
    await assert.rejects(writer.save(inconsistent),semantic)
    assert.deepEqual(db.rows,before)
    assert.equal((await new m.Vault(db).read(writer.id)).raw,raw)
    m.tick(w)
    assert.equal(w.tick,24)
    assert.equal(w.heroes[0].soul.pending,null)
    assert.equal(w.heroes[0].soul.channel,61)
    await writer.save(w)
    assert.equal((await new m.Vault(db).read(writer.id)).raw,await m.encode(w))
  })
}

test('regional clock | 240 timing pairs checked separately on capture and decode',async()=>{
  const totals={valid:0,before:0,after:0,both:0}
  const bad={capture:0,decode:0}
  for(const spell of spells)for(let tick=24;tick<=26;tick++){
    const raw=await m.encode(await fixture(m,spell,tick))
    for(let elapsed=1;elapsed<=5;elapsed++)for(let gap=8;gap<=15;gap++){
      const a=tick-elapsed,p=a-gap
      const before=possible(p,a,5,true),after=possible(a,tick,1,false)
      const key=before?(after?'valid':'after'):(after?'before':'both')
      totals[key]++
      const modify=w=>{
        const s=w.heroes[0].soul
        s.pending.accepted=a
        Object.assign(s,{form:p+24,shared:a+8,regen:a+10,ground:a+36})
      }
      const live=await m.decode(raw)
      modify(live)
      const text=await rewrite(raw,modify)
      const [capture,decode]=await Promise.allSettled([m.encode(live),m.decode(text)])
      if(key==='valid'){
        assert.equal(capture.status,'fulfilled')
        assert.equal(decode.status,'fulfilled')
        assert.equal(capture.value,text)
        assert.equal(await m.encode(decode.value),text)
      }else{
        for(const [name,result] of Object.entries({capture,decode})){
          if(result.status==='fulfilled')bad[name]++
          else assert(semantic(result.reason),String(result.reason))
        }
      }
    }
  }
  console.log('CLOCK_MATRIX',JSON.stringify({totals,acceptedImpossible:bad}))
  assert.deepEqual(totals,{valid:170,before:22,after:40,both:8})
  assert.deepEqual(bad,{capture:0,decode:0})
})
