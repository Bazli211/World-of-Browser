import test from 'node:test'
import assert from 'node:assert/strict'
import {tick} from '../../src/engine.ts'
import {assign} from '../../src/expeditions.ts'
import {arrive} from '../../src/exploration.ts'
import {closeCrossings} from '../../src/generated.ts'
import {ground} from '../../src/regions.ts'
import {landscape} from '../../src/landscape.ts'
import {across,basin} from './fixtures.mjs'

function replay(evict){
  const {w,h,r}=basin(1,{quiet:false})
  let entered=false
  const history=[]
  for(let i=0;i<10000;i++){
    if(evict&&i%67===0)ground(r).router.evict()
    tick(w)
    if(h.regionId===r.id)entered=true
    for(const n of w.news)if(n.time===w.tick&&n.msg.startsWith(h.name+' '))history.push(n)
    if(entered&&h.regionId!==r.id)break
  }
  assert.ok(entered&&h.regionId!==r.id&&!h.trip)
  for(const term of ['set out','discovered','returned to']){
    assert.equal(history.filter(n=>n.msg.includes(term)).length,1)
    assert.ok(h.memories.some(line=>line.includes(term)))
  }
  assert.ok(h.memories.length<=6&&w.news.length<=80)
  return {history,world:JSON.stringify(w)}
}
test('D6 replay the first autonomous journey from the real news stream',()=>{
  const first=replay(false)
  assert.deepEqual(replay(true),first)
  console.log('D6 chronicle',JSON.stringify(first.history))
})
test('D6 no repeated entries during a wait, evacuation or failed discovery tick',()=>{
  const p=landscape(21),[a,b]=across(p)
  let fail=false
  const {w,h,r}=basin(21,{p,terrain:{read(x,y){return fail?undefined:p.read(x,y)}}})
  Object.assign(h,a,{regionId:r.id});arrive(w,h)
  assign(w,h,b)
  for(let i=0;i<60;i++)tick(w)
  closeCrossings(w,r,p.sites.filter(s=>s.kind==='bridge').map(s=>s.id))
  for(let i=0;i<400&&h.trip;i++)tick(w)
  assert.ok(!h.trip)
  assert.equal(w.news.filter(n=>n.msg.includes('abandoned')).length,1)
  assert.equal(w.news.filter(n=>n.msg.includes('returned to')).length,1)
  closeCrossings(w,r,[])
  assign(w,h,{x:201,y:a.y})
  while(h.x!==201&&w.tick<600)tick(w)
  assert.equal(h.x,201)
  for(let i=0;i<2;i++)tick(w)
  const before=JSON.stringify(w)
  fail=true
  assert.throws(()=>tick(w),/unavailable/i)
  assert.equal(JSON.stringify(w),before)
  fail=false
  tick(w)
  assert.equal(w.news.filter(n=>n.msg.includes('reached the objective')).length,1)
  for(let i=0;i<90;i++){
    if(!h.trip)assign(w,h,{x:h.x,y:h.y})
    for(let j=0;j<3;j++)tick(w)
  }
  assert.equal(w.news.length,80)
  assert.equal(h.memories.length,6)
})
