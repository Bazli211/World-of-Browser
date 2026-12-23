import test from 'node:test'
import assert from 'node:assert/strict'
import {old,compare,fresh,shot} from './reference.mjs'
import * as engine from '../../src/engine.ts'
import {live,occupant,quarry} from '../../src/regions.ts'

function seats(){
  const w=fresh()
  assert.ok(old.switchHero(w,{name:'Mira',race:1,affinity:1},'auto'))
  assert.ok(old.switchHero(w,{id:1},'auto'))
  return w
}
test('B3 live queries observe collisions, deaths, pushes and respawns in array order',()=>{
  const w=shot(30,24,32,24),r=old.region(w),[a,b]=r.beasts
  const p={x:32,y:24}
  Object.assign(b,p)
  assert.equal(occupant(r,p),a)
  assert.equal(occupant(r,p,a),b)
  assert.equal(quarry(r,1),b)
  a.spawn=r.clock+10
  assert.equal(occupant(r,p),b)
  assert.equal(quarry(r,0),undefined)
  assert.equal(quarry(r,'1'),undefined)
  b.x++
  assert.equal(occupant(r,p),undefined)
  assert.equal(occupant(r,p,undefined,1),b)
  a.spawn=0
  assert.deepEqual(live(r,p),[a])
  assert.equal(occupant(r,{x:80,y:23}),undefined)
  assert.deepEqual(live(r,{x:-1,y:24},100),[])
})
test('B3 target ties keep the first beast, explicit prey takes precedence',()=>{
  for(const id of [undefined,1]){
    const w=shot(32,24,34,24),r=old.region(w)
    Object.assign(r.beasts[1],{x:30,y:24})
    const pair=compare(w)
    pair.step({attack:true,prey:id})
    assert.equal(r.bolts[0].target,id??0)
    pair.reload()
    pair.step()
  }
})
test('B3 two seats travel, split and swap regions without a second move or attack',()=>{
  const w=seats(),pair=compare(w),[vale,fen]=w.regions
  const step=(host,friend)=>pair.step(host,new Map([[4,friend]]))
  for(let i=0;i<40;i++)step({travel:fen.id},{travel:fen.id})
  const a=w.heroes[0],b=w.heroes[3]
  assert.equal(a.regionId,fen.id)
  assert.equal(b.regionId,fen.id)
  for(const state of [w,pair.world]){
    Object.assign(state.heroes[0],{x:31,y:24})
    Object.assign(state.heroes[3],{x:33,y:24})
    Object.assign(state.regions[1].beasts[0],{x:32,y:24,strike:0,move:0})
  }
  const hp=a.hp
  step({},{})
  assert.ok(a.hp<hp,'equidistant monster selects first actor')
  pair.reload()
  for(let i=0;i<80;i++)step({travel:vale.id},{attack:true})
  assert.deepEqual([a.regionId,b.regionId],[vale.id,fen.id])
  pair.reload()
  for(const state of [w,pair.world]){
    Object.assign(state.heroes[0],fen.pack.link.exit,{move:0})
    Object.assign(state.heroes[3],fen.pack.link.entry,{move:0})
  }
  const visits=[a.visits,b.visits]
  step({travel:fen.id,attack:true},{travel:vale.id,attack:true})
  assert.deepEqual([a.regionId,b.regionId,a.visits,b.visits],[fen.id,vale.id,visits[0]+1,visits[1]+1])
  pair.reload()
})
test('B3 retired hunters retain region-wide targets, dormancy and reclamation',()=>{
  const w=shot(5,24,76,24),r=old.region(w),h=old.player(w)
  assert.ok(old.switchHero(w,{name:'Mira',race:1,affinity:1},'auto'))
  for(const b of r.beasts.slice(1))Object.assign(b,{hp:0,spawn:r.clock+200})
  h.persona='Hunter'
  h.nextTrip=2000
  r.beasts[0].move=r.clock+300
  const pair=compare(w)
  for(let i=0;i<90;i++)pair.step()
  assert.ok(h.x>5)
  for(const [e,state] of [[old,w],[engine,pair.world]]){
    assert.ok(e.switchHero(state,{id:1},'auto'))
    assert.ok(e.switchHero(state,{id:4},'dormant'))
  }
  const frozen=structuredClone(h)
  for(let i=0;i<60;i++)pair.step()
  assert.deepEqual(h,frozen)
  for(const [e,state] of [[old,w],[engine,pair.world]])assert.ok(e.switchHero(state,{id:1},'auto'))
  pair.reload()
  pair.step({prey:0})
})
