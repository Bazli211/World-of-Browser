import assert from 'node:assert/strict'
import test from 'node:test'
import {tick,command,switchHero} from '../../src/engine.ts'
import {fight,challenge} from '../../src/arena.ts'
import {reader} from '../../src/regions.ts'
import {options,book} from '../../src/runes.ts'
import {shape,frost} from '../../src/weave.ts'
import {start} from './world.mjs'

function arena(race=0,rank=0){
 const w=start(race),h=w.heroes[0],r=w.regions[0]
 r[reader]=()=>'.'
 for(const actor of w.heroes.slice(1))Object.assign(actor,{x:26,y:13,move:500,cooldown:500})
 Object.assign(h,{x:8,y:8,level:5,points:4,reinforcement:rank})
 const a=options(h)
 for(const [i,n] of a.slice(1).entries()){
   assert(command(w,h,'learn:'+n.id))
   assert(command(w,h,'slot:'+i+':'+n.id))
 }
 for(const b of r.beasts)Object.assign(b,{x:25,y:14,hp:100,strike:500,move:500})
 const [one,two,three]=r.beasts
 Object.assign(one,{x:10,y:8})
 function cast(i,aim={dir:1}){return i?{aim,slot:i-1,expected:a[i].id}:{aim,burst:true}}
 return {w,r,h,one,two,three,cast}
}
const advance=(w,n)=>{while(n-->0)tick(w)}
test('D | Every turn pivot, direction and leg, seam and final page',()=>{
 for(let dir=0;dir<4;dir++)for(let pivot=1;pivot<=3;pivot++)for(const turn of [1,-1]){
  const z={width:1000,height:1000,[reader]:()=>'.'},p={x:31,y:31},aim={dir,pivot,turn}
  const cells=shape(z,p,book[2],aim)
  assert.equal(cells.length,4)
  for(let i=0;i<4;i++){
   z[reader]=(x,y)=>cells[i].x===x&&cells[i].y===y?'#':'.'
   assert.equal(shape(z,p,book[2],aim).length,i<=pivot?0:i)
  }
 }
 assert.deepEqual(shape({width:1000,height:1000,[reader]:()=>'.'},{x:998,y:999},book[1],{dir:1}),[{x:999,y:999}])
})
test('D | Split once, all ranks, no legacy burn or second attack',()=>{
 for(let rank=0;rank<=3;rank++){
  const {w,r,h,one,two,cast}=arena(0,rank)
  Object.assign(two,{x:10,y:7})
  tick(w,{...cast(0),attack:true});advance(w,2)
  assert.equal(one.hp,90-rank);assert.equal(two.hp,90-rank)
  assert.deepEqual([h.soul.channel,h.mastery,h.cooldown,r.bolts.length,one.burned],[83,1,0,0,0])
 }
})
test('D | Pulse, ash lifetime, paid miss on expiry and one passive per credit',()=>{
 for(const miss of [true,false]){
  const {w,r,h,one,cast}=arena(1,3)
  w.tick=r.clock=99
  if(miss)one.y++
  tick(w,cast(0));advance(w,2)
  const mark=r.residue[0]
  assert.deepEqual([w.tick,mark.end,mark.pulse],[102,142,106])
  one.x=mark.x;one.y=mark.y
  const hp=one.hp
  advance(w,4)
  assert.deepEqual([one.hp,h.mastery,h.soul.channel,mark.pulse],[hp-4,1,83,0])
  advance(w,miss?34:17)
  tick(w,cast(2,{dir:1,mark:mark.id}))
  assert.equal(h.soul.pending.due,miss?143:126)
  advance(w,2)
  assert.equal(h.mastery,miss?1:2)
  assert.equal(r.residue.length,0)
 }
})
test('D | No repeat frost, no third entrant, and one guidance',()=>{
 const {w,r,h,one,two,three,cast}=arena()
 Object.assign(two,{x:11,y:8,move:3})
 tick(w,cast(3));advance(w,2)
 assert.equal(two.move,5);frost(r,two);assert.equal(two.move,5)
 Object.assign(three,{x:9,y:8,move:0});frost(r,three);assert.equal(three.move,0)
 advance(w,5);tick(w,cast(2,{dir:1,pivot:1,turn:-1}))
 const seq=h.soul.seq
 tick(w,{guide:seq})
 assert(h.soul.pending.guided&&h.soul.pending.aim.turn===1)
 tick(w,{guide:seq})
 assert.equal(h.soul.pending,null)
})
test('D | Paid interrupt, no stale slot fallback, automatic travel waits',()=>{
 const {w,h,cast}=arena()
 tick(w,{slot:0,expected:'x',burst:true,attack:true})
 assert.equal(h.cooldown,0);assert.equal(h.soul.channel,100)
 tick(w,cast(0));tick(w,{goal:{x:9,y:8}})
 assert.equal(h.x,8)
 tick(w,{dx:1})
 assert.equal(h.soul.pending,null);assert.equal(h.soul.channel,80);assert.equal(h.mastery,0)
 advance(w,24);tick(w,cast(0))
 assert(switchHero(w,{name:'Sky',race:1,affinity:0},'dormant'))
 assert.equal(h.soul.pending,null)
})
test('D | Terrain interruptions leave complete prior tick, then replay once',()=>{
 for(const i of [0,1,2,3,4]){
  function setup(){
   const {w,r,cast}=arena(i>=3?1:0)
   const a=i===2?cast(2,{dir:1,pivot:1,turn:-1}):cast(0)
   if(i){tick(w,a);advance(w,i===4?5:1)}
   return {w,r,a:i?{}:a}
  }
  const ref=setup()
  let reads=0
  ref.r[reader]=()=>{reads++;return '.'}
  const fx=tick(ref.w,ref.a)
  assert(reads>0)
  for(let fail=1;fail<=reads;fail++){
   const {w,r,a}=setup(),before=JSON.stringify(w)
   let k=0
   r[reader]=()=>++k===fail?undefined:'.'
   assert.throws(()=>tick(w,a),/unavailable/)
   assert.equal(JSON.stringify(w),before)
   r[reader]=()=>'.'
   assert.deepEqual(tick(w,a),fx)
   assert(JSON.stringify(w)===JSON.stringify(ref.w))
  }
 }
})
test('D | Simultaneous lethal signatures, incumbent tie, opposite orders',()=>{
 for(const swap of [true,false]){
   const w=start(),pair=w.heroes.slice(0,2)
   if(swap)pair.reverse()
   const d=challenge(...pair)
   d.fighters[0].x=10
   for(const f of d.fighters)f.hp=1
   const both=new Map(pair.map(h=>[h.id,{burst:true}]))
   for(w.tick=1;w.tick<=3;w.tick++)assert.equal(fight(w,d,both),w.tick===3?pair[1].id:0)
   assert(d.fighters.every(f=>f.hp<=0))
 }
})

test('D | A lethal late pulse owns exactly one boss reward, respawn and refund',()=>{
 const {w,r,h,cast}=arena(1)
 const boss=r.beasts.find(b=>b.boss)
 tick(w,cast(0,{dir:0}));advance(w,2)
 const m=r.residue[0]
 Object.assign(boss,{x:m.x,y:m.y,hp:4})
 advance(w,4)
 assert.deepEqual([boss.spawn,h.kills,h.mastery,h.ore],[r.clock+600,1,1,2])
 const paid=[h.xp,h.gold,h.ore,h.kills]
 advance(w,4);assert.deepEqual([h.xp,h.gold,h.ore,h.kills],paid)
})
