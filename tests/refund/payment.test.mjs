import assert from 'node:assert/strict'
import test from 'node:test'
import {engine,fixture,spells,advance,input} from './stage.mjs'
import {weave} from '../../src/weave.ts'
const m=await engine()
const row=w=>w.heroes[0]
const cast=w=>row(w).soul.pending
const mark=w=>w.regions[0].residue.find(x=>x.owner===1)
for(const spell of spells){
  test(spell+' pays exactly once in the distant Vale before Ashwake pays independently',async()=>{
    const w=await fixture(m,spell),prior=row(w).mastery
    for(const t of [24,25,26]){
      m.tick(w)
      assert.equal(w.tick,t)
      const {soul,mastery}=row(w),{id,credit,refund,pulse}=mark(w)
      assert.deepEqual([soul.channel,mastery,cast(w).latePulse,cast(w).balance],[58,prior+1,id,80])
      assert.deepEqual([id,credit,refund,pulse],['1.1.0',false,false,0])
    }
    m.tick(w)
    assert.deepEqual([cast(w),row(w).soul.channel,row(w).mastery],[null,61,prior+2])
  })
  test(spell+' snapshots each passive and never pays a miss twice',async()=>{
    for(const first of [true,false]){
      const w=await fixture(m,spell,11),slot='slot:3:'
      if(!first)assert(m.command(w,row(w),slot))
      advance(m,w,14,spell)
      assert.equal(mark(w).refund,first)
      // Change loadout between casts through the normal command path.
      assert(m.command(w,row(w),slot+(first?'':'wob.runes:banked-ember')))
      advance(m,w,24)
      assert.equal(cast(w).refund,!first)
      assert.equal(cast(w).latePulse,first?'1.1.0':undefined)
      assert.equal(row(w).soul.channel,first?58:55)
      advance(m,w,27)
      assert.equal(row(w).soul.channel,58)
    }
  })
  test(spell+' miss, consumed mark and lethal Howler payout',async()=>{
    for(const kind of ['miss','removed','boss']){
      const w=await fixture(m,spell),r=w.regions[0],b=r.beasts.find(x=>x.boss)
      if(kind==='removed')r.residue=[]
      else Object.assign(r.beasts[1],{x:25,y:11})
      if(kind==='boss')Object.assign(b,{x:mark(w).x,y:10,hp:4})
      const {mastery,kills,ore}=row(w)
      m.tick(w)
      if(kind!=='boss'){
        assert.equal(cast(w).latePulse,undefined)
        assert.equal(row(w).soul.channel,55)
        assert.equal(row(w).mastery,mastery)
      }else{
        const paid=row(w)
        assert.deepEqual([paid.kills,paid.mastery,paid.ore,paid.soul.channel],[kills+1,mastery+1,ore+2,58])
        const ledger=h=>[h.kills,h.xp,h.ore,h.gold]
        const before=ledger(paid)
        advance(m,w,26)
        assert.deepEqual(ledger(row(w)),before)
        assert.equal(w.regions[0].beasts.find(x=>x.boss).spawn,618)
      }
    }
  })
}
test('A newly active Vale can settle pulse and Ashwake together without a receipt',async()=>{
  const w=await fixture(m,'kindle',13)
  assert(m.switchHero(w,{id:4},'auto'))
  while(w.tick<19)m.tick(w)
  assert(m.switchHero(w,{id:1},'auto'))
  const h=row(w),p=h.soul
  assert.equal(p.shared,20)
  // Local step 16 accepts Ashwake, step 18 releases it and pulses.
  const a={slot:0,expected:h.build.slots[0],aim:{dir:2}}
  m.tick(w,a)
  assert.equal(cast(w).due,mark(w).pulse)
  const target=w.regions[0].beasts[1]
  Object.assign(target,{x:mark(w).x,y:mark(w).y,move:999})
  assert.equal(cast(w).accepted,20)
  assert.equal(cast(w).latePulse,undefined)
  advance(m,w,22)
  assert.equal(cast(w),null)
  assert.equal(row(w).soul.channel,61)
})
test('Paid Blight survives movement, handoff, dormancy, trial and death',async()=>{
  for(const reason of ['move','rest','trial','fall']){
    const w=await fixture(m,'kindle',24)
    assert(m.switchHero(w,{id:1},'auto'))
    assert.equal(cast(w).latePulse,'1.1.0')
    if(reason==='rest')assert(m.switchHero(w,{id:4},'dormant'))
    if(reason==='move'){row(w).move=0;m.tick(w,{dx:-1})}
    if(reason==='trial'){
      const v=w.heroes[2]
      Object.assign(v,{level:3,points:2})
      assert(m.command(w,v,'trial')&&m.command(w,row(w),'trial'))
    }
    if(reason==='fall'){
      row(w).hp=1
      Object.assign(w.regions[0].beasts[6],{x:21,y:11,strike:0})
      m.tick(w)
      assert.equal(row(w).falls,1)
    }
    assert.equal(cast(w),null,reason)
    // A newly active Vale releases the second spell before the fatal hit.
    assert.equal(row(w).soul.channel,reason==='fall'?61:58,reason)
  }
})
test('Resolver isolates simultaneous owners irrespective of actor order',async()=>{
  for(const reverse of [false,true]){
    const w=await fixture(m),r=w.regions[0],h=row(w),other=w.heroes[2]
    const c=structuredClone(mark(w))
    other.soul=structuredClone(h.soul)
    other.soul.pending.owner=other.id
    Object.assign(other,h.soul.pending.origin)
    r.residue.push({...c,id:'3.1.0',owner:3,x:21,y:11})
    Object.assign(r.beasts[6],{x:21,y:11})
    const turns=[h,other].map(p=>[p,p,{}])
    r.clock++
    weave(w,r,reverse?turns.reverse():turns,()=>{},[])
    for(const p of [h,other]){
      assert.equal(p.soul.pending.latePulse,p.id+'.1.0')
      assert.equal(p.soul.channel,58)
    }
  }
})

test('Death after pulse on the same tick cancels the future cast without losing credit',async()=>{
  const w=await fixture(m)
  row(w).hp=1
  Object.assign(w.regions[0].beasts[6],{x:21,y:11,strike:0})
  m.tick(w)
  assert.deepEqual([row(w).falls,row(w).soul.channel,cast(w)],[1,58,null])
})
test('Immediate hits spend the mark credit even if the pulse also hits',async()=>{
  for(const spell of spells){
    const w=await fixture(m,spell,11)
    const b=w.regions[0].beasts[1]
    Object.assign(b,{x:23,y:10,hp:100,move:100})
    m.tick(w,input(spell))
    while(w.tick<14)m.tick(w)
    assert.equal(mark(w).credit,false)
    const before=row(w).mastery
    while(w.tick<18)m.tick(w)
    assert.equal(row(w).mastery,before)
    assert.equal(row(w).soul.channel,83)
  }
})
