import {observed} from './observe.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const {engine}=await import('../refund/stage.mjs')
const m=await engine()
const {ground,reader}=await import('../../src/regions.ts')
for(const race of [0,1])test('Observer is passive across eviction, RNG and an actual debit '+race,async()=>{
  const a=m.start(race),h=a.heroes[0]
  h.ore=3
  assert(m.switchHero(a,{name:'Sky',race:1-race,affinity:0},'auto'))
  const b=await m.decode(await m.encode(a))
  const ledger=[]
  for(let i=0;i<350;i++){
    if(i%59===0)ground(a.regions[1]).router.evict()
    const play=()=>observed(m.tick,a)
    const fx=i%2?m.tick(b):null
    const round=play()
    assert.deepEqual(round.effects,fx??m.tick(b))
    assert.equal(JSON.stringify(a),JSON.stringify(b))
    ledger.push(...round.rows)
  }
  assert.equal(await m.encode(a),await m.encode(b))
  const [payment]=ledger.filter(row=>row.kind==='forge'&&row.ok&&row.id===1)
  assert.equal(payment.before-payment.ore,3)
  assert.equal(payment.rank-payment.prior,1)
  for(const kind of ['intent','launch','impact','step','cast','credit'])assert(ledger.some(r=>r.kind===kind),kind)
  for(const hit of ledger.filter(row=>row.kind==='impact')){
    assert(ledger.some(r=>r.id===hit.id&&r.kind==='launch'&&r.target===hit.intended&&r.t===hit.launch))
  }
})
test('No event escapes from an interrupted transaction',async()=>{
  const w=m.start(),r=w.regions[0],h=w.heroes[0]
  h.ore=3
  assert(m.switchHero(w,{name:'Sky',race:1,affinity:0},'auto'))
  const before=await m.encode(w)
  const raw=r[reader]
  r[reader]=()=>undefined
  try{ assert.throws(()=>observed(m.tick,w,{dx:1}),/unavailable/) }
  finally{if(raw)r[reader]=raw;else delete r[reader]}
  assert.equal(await m.encode(w),before)
  const rows=observed(m.tick,w,{dx:1}).rows
  assert.equal(rows.filter(x=>x.id===1&&x.kind==='forge'&&x.ok).length,1)
})
