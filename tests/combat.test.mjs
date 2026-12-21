import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createWorld,player,region,switchHero,tick,trial} from '../src/engine.ts'
import {inscribe,limit} from '../src/fields.ts'
import {open} from '../src/regions.ts'
import {decode} from '../src/storage.ts'
import legacy from './fixtures/f03-legacy-v2.json' with {type:'json'}

const restore=w=>decode(JSON.stringify(w))
function range(element=0){
  const w=createWorld(2026,'Reed',0,element),r=region(w),h=player(w)
  Object.assign(h,{level:12,points:11,mastery:12,x:7,y:10})
  for(const b of r.beasts)Object.assign(b,{hp:0,spawn:1000})
  const b=r.beasts[0]
  Object.assign(b,{x:8,y:10,kind:2,hp:46,spawn:0,move:100,strike:1})
  return {w,r,h,b}
}
function learn(w,h,id,slot){
  assert.ok(command(w,h,'learn:wob.base:'+id))
  if(slot!==undefined)assert.ok(command(w,h,'slot:'+slot+':wob.base:'+id))
}
test('all four affinities leave local tile effects, respect walls, expire, and replay identically',()=>{
  for(const [i,kind] of ['burn','chill','root','push'].entries()){
    const {w,r,h,b}=range(i)
    learn(w,h,'wave',0)
    const wall=r.terrain[10];r.terrain[10]=wall.slice(0,8)+'O'+wall.slice(9)
    tick(w,{slot:0})
    assert.equal(r.fields.length,0);assert.deepEqual(h.build.ready,{})
    r.terrain[10]=wall
    tick(w,{slot:0})
    assert.ok(b.hp<46&&r.fields.length>0&&r.fields.every(f=>f.kind===kind&&open(r,f)&&f.owner===1))
    assert.ok([b.burned,b.chilled,b.rooted,b.x===9][i])
    const copy=restore(w)
    for(let j=0;j<24;j++){tick(w);tick(copy)}
    assert.equal(r.fields.length,0)
    assert.deepEqual(copy,w)
  }
})
test('overlapping tiles combine in either order, stay bounded and disappear on dormancy',()=>{
  const {w,r,h}=range()
  for(const [a,b,kind] of [['burn','chill','steam'],['chill','root','mud'],['burn','push','flare']]){
    for(const order of [[a,b],[b,a]]){
      r.fields=[]
      for(const k of order)inscribe(r,h,h,k)
      assert.equal(r.fields.length,1);assert.equal(r.fields[0].kind,kind)
    }
  }
  for(let y=0;y<r.height;y++)for(let x=0;x<r.width;x++)inscribe(r,{x,y},h,'burn')
  assert.equal(r.fields.length,limit)
  assert.deepEqual(restore(w),w)
  for(const change of [f=>f.owner=0,f=>f.kind='code',f=>f.x=-1,f=>f.end+=1]){
    const bad=structuredClone(w);change(region(bad).fields[0]);assert.throws(()=>restore(bad))
  }
  assert.ok(switchHero(w,{name:'Rain',race:1,affinity:0},'dormant'))
  assert.equal(r.fields.length,0)
})
test('a defensive technique and a passive mitigate real hits, with a cooldown bound to skill ID',()=>{
  const {w,h}=range(),plain=range()
  learn(w,h,'block',0);learn(w,h,'hide',3)
  tick(plain.w);tick(w,{slot:0})
  assert.ok(h.hp>plain.h.hp&&h.hp<100)
  assert.equal(h.build.block,13)
  assert.equal(h.build.ready['wob.base:block'],39)
  assert.ok(command(w,h,'slot:0:')&&command(w,h,'slot:1:wob.base:block'))
  const after=restore(w)
  for(let i=2;i<39;i++)tick(after,{slot:1})
  assert.equal(player(after).build.block,13)
  tick(after,{slot:1})
  assert.equal(player(after).build.block,51)
  const ward=range()
  assert.ok(command(ward.w,ward.h,'ward'))
  for(const id of ['wave','block','hide'])learn(ward.w,ward.h,id)
  learn(ward.w,ward.h,'veil',2)
  const hp=ward.h.hp
  tick(ward.w,{slot:2})
  assert.equal(ward.h.hp,hp)
})
test('quickening applies only when equipped and an empty, invalid or out-of-range cast is free',()=>{
  const {w,h,b}=range(2)
  learn(w,h,'wave',0);learn(w,h,'echo',3)
  b.x=11
  for(const slot of [0,1,-1,3,0.5])tick(w,{slot})
  assert.deepEqual(h.build.ready,{})
  b.x=8;tick(w,{slot:0})
  assert.equal(h.build.ready['wob.base:wave'],w.tick+39)
  assert.ok(command(w,h,'slot:3:'))
  while(w.tick<45)tick(w,{slot:0},new Map([[2,{}],[3,{}]]))
  assert.equal(h.build.ready['wob.base:wave'],w.tick+42)
})
test('active and autonomous builds share duel cooldowns, with both defenses resolved before hits',()=>{
  const w=createWorld(12,'Reed',0,0),[a,b]=w.heroes
  for(const h of [a,b]){
    Object.assign(h,{level:7,points:6,mastery:14})
    assert.ok(command(w,h,'ward'))
    for(const id of ['wave','block','hide'])learn(w,h,id)
    learn(w,h,'veil',0);assert.ok(command(w,h,'slot:1:wob.base:wave'))
  }
  trial(w,b);trial(w,a)
  const [f,g]=w.duels[0].fighters
  f.x=g.x-1
  tick(w,{slot:1,burst:true})
  assert.equal(g.hp,g.cap)
  assert.equal(a.build.ready['wob.base:wave'],43)
  assert.equal(b.build.ready['wob.base:veil'],55)
  const resume=restore(w)
  for(let i=0;i<242;i++){
    const action={attack:true,slot:i%2,burst:true}
    tick(w,action);tick(resume,action)
  }
  assert.deepEqual(w,resume);assert.equal(w.duels.length,0)
})
test('migrated heroes use the new rules autonomously, contest a crown and retain their build on reclaim',()=>{
  const w=restore(legacy),h=w.heroes[0],sleeper=structuredClone(w.heroes[3])
  const rival=w.heroes[1]
  Object.assign(rival,{level:4,points:3,power:0,guard:0,xp:0})
  assert.ok(trial(w,rival))
  let duel=false
  for(let i=0;i<5000;i++){
    tick(w)
    if(w.duels.length)duel=true
    if(duel&&!w.duels.length&&Object.keys(h.build.ready).length&&h.life.battles.length)break
  }
  assert.ok(duel&&h.life.battles.length&&Object.keys(h.build.ready).length)
  assert.deepEqual(w.heroes[3],sleeper)
  const copy=restore(w),snapshot=structuredClone(h)
  assert.ok(switchHero(copy,{id:h.id},'auto'))
  assert.deepEqual(player(copy),{...snapshot,mode:'active'})
})
