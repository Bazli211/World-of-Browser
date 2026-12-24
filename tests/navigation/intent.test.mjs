import test from 'node:test'
import assert from 'node:assert/strict'
import {tick,switchHero} from '../../src/engine.ts'
import {assign} from '../../src/expeditions.ts'
import {arrive} from '../../src/exploration.ts'
import {landscape} from '../../src/landscape.ts'
import {basin,seeds,straight} from './fixtures.mjs'

test('D2 all 26 Explorers keep the original review interval and complete the straight road',()=>{
  for(const seed of seeds){
    const row=straight(200,0,true,seed)
    assert.equal(row.deadline,704)
    assert.equal(row.arrival,762)
    assert.ok(row.returned>row.arrival)
  }
  console.log('D2 straight',seeds.length,'arrivals at tick 762')
})
function travellers(){
  const a=basin(21,{p:landscape(21,256,160)})
  const {w,r,h}=a
  const b=w.heroes[1]
  for(const hero of [h,b]){
    Object.assign(hero,{regionId:r.id,mode:'auto',x:14,y:8})
    arrive(w,hero)
  }
  assign(w,h,{x:45,y:8})
  assign(w,b,{x:5,y:8})
  return {...a,b}
}
test('D2 independent purposes, progress and immediate reclamation including dormancy',()=>{
  const {w,h,b}=travellers()
  for(let i=0;i<9;i++)tick(w)
  assert.deepEqual([h.x,b.x,h.trip.moves,b.trip.moves,h.trip.progress],[17,11,2,2,9])
  const target=b.trip.target
  assert.ok(switchHero(w,{id:h.id},'dormant'))
  assert.ok(!h.trip)
  assert.equal(w.heroes[3].mode,'dormant')
  while(h.move>w.tick+1)tick(w)
  tick(w,{dx:-1})
  assert.equal(h.x,16)
  assert.deepEqual(b.trip.target,target)
  assert.ok(switchHero(w,{id:4},'dormant'))
  const pos=h.x
  for(let i=0;i<35;i++)tick(w)
  assert.equal(h.x,pos)
  assert.equal(h.mode,'dormant')
  assert.throws(()=>assign(w,h,{x:30,y:8}),/expedition/)
})
test('D2 injury and an urgent petition interrupt with separate reasons',()=>{
  const {w,h,b}=travellers()
  h.hp=1;h.potions=0
  w.crowns[b.faction]=3
  w.civ.crises.push({id:b.id,king:3,f:b.faction,start:0,due:600,phase:'petition',back:1,oppose:1})
  Object.assign(b,{x:12,y:8})
  for(let i=0;i<3;i++)tick(w)
  assert.equal(h.trip.reason,'retreat')
  assert.equal(b.trip.reason,'crown duty')
  assert.equal(b.x,13)
})
