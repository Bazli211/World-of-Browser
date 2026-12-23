import test from 'node:test'
import assert from 'node:assert/strict'
import {compare,old,shot,reference} from './reference.mjs'
import {tick} from '../../src/engine.ts'
import {reader} from '../../src/regions.ts'
const fields=await reference('fields')

function equip(w,skill,affinity=0){
  const h=old.player(w)
  Object.assign(h,{level:12,points:11,mastery:12,affinity})
  assert.ok(old.command(w,h,'learn:wob.base:'+skill))
  assert.ok(old.command(w,h,'slot:0:wob.base:'+skill))
  return h
}
test('B4 first of two interceptors gets hit exactly once at a seam',()=>{
  const w=shot(30,24,34,24),r=old.region(w)
  for(const b of r.beasts.slice(1,3))Object.assign(b,{x:32,y:24,hp:1})
  const pair=compare(w)
  pair.step({prey:0})
  pair.reload()
  const hits=pair.step().filter(f=>f.kind==='hit')
  assert.equal(hits.length,1)
  assert.deepEqual([hits[0].x,r.beasts[0].hp,r.beasts[1].hp,r.beasts[2].hp,r.bolts.length],[32,1,0,1,0])
  for(let i=0;i<5;i++)pair.step()
  assert.equal(old.player(w).kills,1)
})
test('B4 only an adjacent final target can catch a missed shot',()=>{
  for(const delta of [1,2]){
    const w=shot(30,30,34,34),pair=compare(w)
    pair.step({prey:0})
    for(const state of [w,pair.world])old.region(state).beasts[0].x+=delta
    pair.reload()
    const hits=[]
    for(let i=0;i<3;i++)hits.push(...pair.step().filter(f=>f.kind==='hit'))
    assert.equal(hits.length,delta===1?1:0)
    assert.equal(old.region(w).bolts.length,0)
  }
})
test('B4 the original owner receives one reward after crossing a gate',()=>{
  const w=shot(3,24,7,24),r=old.region(w),h=old.player(w),pair=compare(w)
  pair.step({prey:0})
  pair.step({travel:w.regions[0].id})
  assert.equal(h.regionId,'wob.base:vale')
  assert.equal(r.bolts.length,1)
  pair.reload()
  for(let i=0;i<30;i++)pair.step()
  assert.deepEqual([r.bolts.length,h.kills,h.xp],[0,1,20])
})
test('B4 trees and rocks block a cast in both directions without charging it',()=>{
  for(const [x,y] of [[21,15],[72,10]])for(const d of [-1,1]){
    const w=shot(x-d,y,x+d,y),r=old.region(w),h=equip(w,'lance')
    for(const b of r.beasts.slice(1))Object.assign(b,{hp:0,spawn:100})
    h.move=w.tick+10
    const pair=compare(w)
    pair.step({slot:0,prey:0})
    assert.deepEqual([h.cooldown,h.build.ready,r.bolts,r.fields],[0,{},[],[]])
  }
})
test('B4 clipped waves, diagonal lances and overlapping marks preserve reactions and local expiry',()=>{
  for(const [affinity,prior,kind] of [[0,'chill','steam'],[1,'root','mud'],[2,'chill','mud'],[3,'burn','flare']]){
    for(const [skill,x,y,u,v] of [['wave',31,31,32,32],['wave',1,24,2,24],['lance',30,30,34,34]]){
      const w=shot(x,y,u,v),h=equip(w,skill,affinity),r=old.region(w)
      fields.inscribe(r,{x:u,y:v},h,prior)
      const pair=compare(w)
      pair.step({slot:0})
      const mark=r.fields.find(p=>p.x===u&&p.y===v)
      assert.equal(mark.kind,kind)
      assert.equal(mark.end,r.clock+24)
      assert.ok(h.build.ready['wob.base:'+skill]>w.tick)
      for(let i=0;i<23;i++)pair.step()
      assert.ok(r.fields.length)
      pair.reload()
      pair.step()
      assert.equal(r.fields.length,0)
    }
  }
})
test('B4 missing ground under a wave fails before a cooldown or mark is committed',()=>{
  const w=shot(31,31,32,32),h=equip(w,'wave'),r=old.region(w)
  r[reader]=(x,y)=>x===29&&y===29?undefined:r.terrain[y][x]
  assert.throws(()=>tick(w,{slot:0}),/Invalid/)
  assert.deepEqual([h.build.ready,r.fields],[{},[]])
})
test('B4 a burning target pushed across x 32 takes flare and patch damage on the fifth local tick',()=>{
  const w=shot(30,32,31,32),r=old.region(w),h=equip(w,'wave',3),b=r.beasts[0]
  Object.assign(b,{hp:46,burned:r.clock+20,source:h.id})
  for(let x=1;x<=31;x++)fields.inscribe(r,{x,y:24},h,'chill')
  fields.inscribe(r,{x:32,y:32},h,'burn')
  const pair=compare(w)
  pair.step({slot:0})
  assert.deepEqual([r.clock,b.x,r.fields.length,r.fields.at(-1).kind],[4,32,32,'push'])
  assert.ok(r.fields.some(f=>f.x===32&&f.y===32&&f.kind==='flare'))
  assert.ok(r.patches.some(p=>p.x===32&&p.y===32&&p.owner===h.id))
  pair.reload()
  const hp=b.hp
  pair.step()
  assert.deepEqual([r.clock,hp-b.hp],[5,8])
})
