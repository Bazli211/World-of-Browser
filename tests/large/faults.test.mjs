import test from 'node:test'
import assert from 'node:assert/strict'
import {frontier} from '../../host/large/world.mjs'
import {Room} from '../../host/large/room.mjs'
import {project} from '../../host/large/view.mjs'
import {client} from './client.mjs'
import {pair,direct,compare,checkLocal} from './oracle.mjs'
import {audit} from '../../src/civ.ts'
import {arrive} from '../../src/exploration.ts'
import {reader,ground} from '../../src/regions.ts'
import {editSurface} from '../../src/persistence/surface.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import {cellAt} from '../../host/large/pages.mjs'
const action=(a,n=1,ctx=1)=>({input:{a,n,ctx}})
const both=r=>r.seats.map((_,i)=>{const c=client(r,i);c.poll(0);return c})

test('F-T01/02/10 opposite seams, hundreds of tiles apart, edited pages and padded coordinates',()=>{
  const w=frontier(),r=w.regions[1],room=new Room(w)
  const heroes=[w.heroes[0],w.heroes[3]]
  editSurface(w,r,[{x:500,y:500,tile:':'}])
  for(const h of heroes){h.regionId=r.id;arrive(w,h)}
  // Controlled relocations stand in for travel. F6 walks the actual route.
  const [a,b]=both(room)
  const edges=[0,31,32,79,80,500,501,991,992,999,500]
  for(const [i,x] of edges.entries()){
    const y=x
    for(const [j,h] of heroes.entries())Object.assign(h,j&&i<10?{x:999-x,y:999-y}:{x,y})
    for(const [j,c] of [a,b].entries()){
      const h=heroes[j],v=c.poll(i+1,{rev:i?c.state.rev:0}).view
      checkLocal(w,h.id,v.entities)
      if(i===10)assert.equal(cellAt(v,x,y),':')
      c.poll(i+1,action({goal:{x:h.x,y:h.y}},i+1))
      for(const bad of [-1,1000,1001,1023,.5]){
        assert.throws(()=>c.send(i+1,action({goal:{x:bad,y:h.y}},i+2)))
        assert.throws(()=>c.send(i+1,action({goal:{x:h.x,y:bad}},i+2)))
      }
    }
  }
  assert.equal(w.tick,0)
})
test('F-T03/08 an interrupted gate, A-B-A, two stale replies and a fall fence',()=>{
  const w=frontier(21,128),h=w.heroes[3],r=w.regions[1],room=new Room(w)
  Object.assign(h,{x:10,y:10})
  const [,c]=both(room),old=c.send(1,action({travel:r.id}))
  const original=r[reader],before=JSON.stringify(w)
  r[reader]=Object.assign(()=>undefined,{ground:ground(r)})
  assert(!room.step(2))
  assert.equal(JSON.stringify(w),before)
  r[reader]=original
  room.step(3)
  const middle=c.poll(4)
  assert.equal(middle.view.ctx,2)
  const delayed=c.send(5,action({travel:w.regions[0].id},2,2))
  room.step(5);room.step(6)
  const home=c.poll(7)
  assert.equal(home.view.ctx,3)
  for(const stale of [old,delayed])assert.equal(c.accept(stale),home)
  assert.equal(h.visits,2)
  h.hp=1
  const beast=w.regions[0].beasts[0]
  Object.assign(beast,{x:h.x+1,y:h.y,strike:0,move:30})
  room.step(9)
  assert.equal(h.falls,1)
  assert.equal(c.poll(10).view.ctx,4)
})
test('F-T04 two paid shots, lost reward replies, reverse resume, occupied lair and second life',()=>{
  const w=frontier(21,128),r=w.regions[0],boss=r.beasts[16]
  for(const i of [0,3])Object.assign(w.heroes[i],{x:22,y:6})
  boss.hp=1
  const room=new Room(w),clients=both(room),ref=frontier(21,128)
  for(const i of [0,3])Object.assign(ref.heroes[i],{x:22,y:6})
  ref.regions[0].beasts[16].hp=1
  let time=0
  const step=(a={},b={})=>{
    const {all}=direct(ref,a,b)
    assert(room.step(++time))
    compare(w,ref,room.lastEffects,all)
  }
  for(const c of clients)c.send(0,action({prey:16,life:1}))
  step({prey:16},{prey:16})
  assert.equal(boss.spawn,601)
  const rewards=()=>[0,3].map(i=>{const {xp,kills,mastery,contract,gold}=w.heroes[i];return {xp,kills,mastery,contract,gold}})
  const first=rewards()
  assert.equal(first[0].kills+first[1].kills,1)
  for(const i of [1,0]){
    clients[i].send(2)
    clients[i]=client(room,i,3,clients[i].control)
    clients[i].poll(3)
  }
  assert.deepEqual(rewards(),first)
  while(r.clock<600)step()
  for(const world of [w,ref]){
    const b=world.regions[0].beasts[0]
    Object.assign(b,{x:22,y:5,move:630,hp:24,spawn:0,burned:0})
  }
  // A sealed pocket has no legal relocation until the route reopens.
  for(const world of [w,ref]){
    const area=world.regions[0]
    area[reader]=(x,y)=>Math.abs(x-22)+Math.abs(y-5)===1?'#':area.terrain[y][x]
  }
  step()
  for(const world of [w,ref])delete world.regions[0][reader]
  assert.equal(boss.spawn,601)

  step()
  assert.equal(boss.spawn,0)
  for(const c of clients){
    const v=c.poll(603).view
    assert.equal(v.entities.b16.life,2)
    assert.throws(()=>c.send(604,action({prey:16,life:1},2,v.ctx)))
    c.send(604,action({prey:16,life:2},2,v.ctx))
  }
  for(const world of [w,ref]){
    for(const i of [0,3])Object.assign(world.heroes[i],{x:22,y:6,cooldown:0})
    world.regions[0].beasts[16].hp=1
  }
  step({prey:16},{prey:16})
  assert.equal(boss.spawn,r.clock+600)
  console.log('F7 rewards',JSON.stringify({first,second:rewards(),deadline:boss.spawn}))
})
test('F-T05 paid page seam shot leaves shooter behind, is intercepted and survives retry and portable reload',async()=>{
  const w=frontier(21,128),r=w.regions[1],h=w.heroes[3]
  Object.assign(h,{regionId:r.id,x:29,y:8})
  arrive(w,h)
  const b=r.beasts[0]
  Object.assign(b,{x:34,y:8,move:22})
  const room=new Room(w),[,c]=both(room)
  c.send(1,action({prey:0,life:1}))
  room.step(2)
  assert.equal(h.cooldown,7)
  assert.equal(r.bolts[0].owner,4)
  Object.assign(r.beasts[1],{x:32,y:8,move:22})
  c.poll(3,action({dx:-1,dy:0,attack:false},2))
  room.step(4)
  assert.equal(r.bolts[0].path[0].x,32)
  const before=await encode(w),ref=await decode(before),old=r[reader]
  r[reader]=Object.assign((x,y)=>x===32&&y===8?undefined:old(x,y),{ground:ground(r)})
  assert(!room.step(5))
  r[reader]=old
  assert.equal(await encode(w),before)
  room.w=await decode(before)
  const hp=r.beasts[1].hp
  for(let t=0;t<100;t++){
    const {all}=direct(ref,{},t<6?{dx:-1,dy:0,attack:false}:{})
    assert(room.step(6+t*100))
    compare(room.w,ref,room.lastEffects,all)
    if(!t){
      const area=room.w.regions[1]
      assert(area.beasts[1].hp<hp&&area.beasts[0].hp===b.hp)
      assert.equal(room.w.heroes[3].cooldown,7)
    }
    if(t===5)c.poll(600,action({dx:0,dy:0,attack:false},3))
    if(t%10===0)c.poll(6+t*100)
  }
})
test('F-T07 seeded drops, duplicates, delays and 1/5/30s disconnects converge',()=>{
  const w=frontier(53,128),room=new Room(w)
  let [a,b]=both(room),delayed,now=0,drops=0,dups=0
  for(let t=1;t<=220;t++){
    now+=100
    a.poll(now)
    const m=b.send(now)
    if(t%7===0)drops++
    else if(t%13===0)delayed=m
    else{
      const state=b.accept(m)
      if(t%11===0){assert.equal(b.accept(m),state);dups++}
      if(delayed&&state.rev>=delayed.r+2){assert.equal(b.accept(delayed),state);delayed=null}
      assert.deepEqual(state.view,project(room,room.seats[1]))
    }
    assert(room.step(now))
  }
  for(const ms of [1000,5000,30000]){
    const before=w.tick
    for(let i=0;i<ms;i+=100){now+=100;a.poll(now);assert(room.step(now))}
    assert.equal(w.tick,before+ms/100)
    b=client(room,1,now,b.control)
    assert.deepEqual(b.poll(now).view,project(room,room.seats[1]))
    const tick=w.tick
    assert(!room.step(now+=30000))
    assert.equal(w.tick,tick)
    a=client(room,0,now,a.control)
    b=client(room,1,now,b.control)
  }
  console.log('F7 convergence',JSON.stringify({drops,dups,tick:w.tick}))
})
test('F-T08 the end of a day discards even provisional economic changes',()=>{
  const w=pair(53),room=new Room(w)
  for(let t=0;t<599;t++)direct(w)
  const ref=structuredClone(w)
  const [a]=both(room)
  a.send(1,{order:{seq:1,ctx:1,rev:1,cmd:'contract'}})
  const before=JSON.stringify(w)
  audit.close=()=>{throw Error('Invalid or unavailable terrain')}
  try{assert(!room.step(2))}finally{delete audit.close}
  assert.equal(JSON.stringify(w),before)
  assert.equal(room.seats[0].ack,0)
  for(let i=0;i<=100;i++){
    const {all}=direct(ref,{},{},i?[]:[[1,'contract']])
    assert(room.step(3+i))
    compare(w,ref,room.lastEffects,all)
  }
})

import {island,defeat} from '../navigation/island.mjs'
import {switchHero} from '../../src/engine.ts'
import {closeCrossings} from '../../src/generated.ts'
test('F-T09 an offscreen sealed Howler follows the independent regional clock',()=>{
  function scene(){
    const s=island(21),{w,h,r}=s
    defeat(s)
    assert(switchHero(w,{name:'Mira',race:1,affinity:1},'auto'))
    assert(switchHero(w,{id:1},'auto'))
    Object.assign(h,{x:6,y:10,regionId:w.regions[0].id})
    arrive(w,h)
    closeCrossings(w,r,s.bridges)
    return s
  }
  const {w,r,boss,bridges}=scene(),ref=scene(),room=new Room(w)
  const [a,b]=both(room)
  assert(!ground(r).same(boss))
  while(r.clock<=602){
    const {all}=direct(ref.w)
    if(w.tick%200===0){a.poll(w.tick);b.poll(w.tick)}
    assert(room.step(w.tick))
    compare(w,ref.w,room.lastEffects,all)
    if(r.clock<601)assert.equal(boss.spawn,601)
    else assert.equal(boss.spawn,0)
  }
  assert(!a.state.view.entities.b16&&!b.state.view.entities.b16)
  assert.equal(bridges.length,3)
})
test('F-T09 a camp beyond three closed bridges remains offscreen and isolated',()=>{
  function scene(){
    const s=island(21,{east:true,howler:false}),{w,r}=s
    assert(switchHero(w,{name:'Mira',race:1,affinity:1},'auto'))
    assert(switchHero(w,{id:1},'auto'))
    closeCrossings(w,r,s.bridges)
    return s
  }
  const {w,r}=scene(),ref=scene(),room=new Room(w)
  const [a,b]=both(room)
  assert(!ground(r).same(r.pack.region.camps[0]))
  for(let t=1;t<=601;t++){
    const {all}=direct(ref.w)
    assert(room.step(t))
    compare(w,ref.w,room.lastEffects,all)
  }
  assert.equal(r.clock,150)
  for(const c of [a,b])assert(!JSON.stringify(c.poll(602).view).includes('Moss Hollow'))
})
