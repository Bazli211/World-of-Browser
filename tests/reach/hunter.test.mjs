import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,install,tick,switchHero} from '../../src/engine.ts'
import {routes,plan} from '../../src/exploration.ts'
import {reader,reachable,nextStep,bundled,clear} from '../../src/regions.ts'
import {fromRows} from './fixtures.mjs'

function hunter(barrier='#',alternative=true){
  const w=createWorld(31,'Ada',0,0),r=w.regions[0],h=w.heroes[0]
  switchHero(w,{name:'Bo',race:1,affinity:2},'auto')
  w.heroes[1].mode=w.heroes[2].mode='dormant'
  Object.assign(h,{persona:'Hunter',x:5,y:8})
  const rows=Array.from({length:r.height},()=>Array(r.width).fill('.'))
  for(let x=7;x<=9;x++)for(let y=7;y<=9;y++)if(x!==8||y!==8)rows[y][x]=barrier
  const index=fromRows(rows)
  r[reader]=Object.assign((x,y)=>rows[y][x],{ground:index})
  r.beasts.length=alternative?2:1
  for(const [i,b] of r.beasts.entries())Object.assign(b,{x:i?5:8,y:i?16:8,move:1000,strike:1000,hp:10})
  return {w,r,h,index}
}
test('retired hunter pursues the farther eligible target and finishes a hunt',()=>{
  const {w,r,h}=hunter()
  assert.ok(!reachable(r,r.beasts[0],h))
  tick(w)
  assert.deepEqual([h.x,h.y],[5,9])
  for(let i=0;i<56;i++)tick(w)
  assert.equal(h.kills,1)
  assert.equal(r.beasts[0].hp,10)
  assert.ok(r.beasts[1].spawn)
})
test('a ranged opportunity permits combat from reachable ground',()=>{
  const {w,r,h}=hunter('~',false)
  assert.ok(!reachable(r,r.beasts[0],h)&&clear(r,{x:7,y:8}))
  for(let i=0;i<3;i++)tick(w)
  assert.equal(h.kills,1)
  assert.deepEqual([h.x,h.y],[5,8])
})
test('no hunting route waits safely and temporary blockers are reconsidered',()=>{
  const {w,r,h}=hunter('#',false)
  for(let i=0;i<50;i++)tick(w)
  assert.deepEqual([h.x,h.y,h.kills],[5,8,0])
  const goal={x:5,y:12}
  const blocked=q=>q.x===5&&q.y===9
  assert.notDeepEqual(nextStep(r,h,goal,blocked),{x:5,y:9})
  assert.deepEqual(nextStep(r,h,goal),{x:5,y:9})
  assert.equal(nextStep(r,h,goal,()=>true),undefined)
})
test('routes check both sides of a gate and discard obsolete destinations',()=>{
  for(const side of [0,1]){
    const w=createWorld(31,'Ada',0,0),second=install(w,bundled),r=w.regions[side],h=w.heroes[0]
    const gate=side?bundled.link.entry:bundled.link.exit
    const rows=Array.from({length:r.height},()=>Array(r.width).fill('.'))
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])rows[gate.y+dy][gate.x+dx]='#'
    r[reader]=Object.assign((x,y)=>rows[y][x],{ground:fromRows(rows)})
    assert.ok(!routes(w,h.regionId,h).has(second.id))
    h.exploration.target=second.id
    plan(w,h)
    assert.equal(h.exploration.target,'')
    assert.equal(h.journey,'')
    if(side){
      Object.assign(h,bundled.link.exit)
      tick(w,{travel:second.id})
      assert.equal(h.regionId,w.regions[0].id)
    }
  }
})
test('interaction requires a reachable legal standing point',()=>{
  const {h,index,r}=hunter('~',false)
  assert.equal(index.approach(h,r.beasts[0],1,()=>true),undefined)
  assert.equal(index.approach(h,r.beasts[0],2,()=>false),undefined)
  assert.deepEqual(index.approach(h,r.beasts[0],2,q=>q.y===8&&q.x===6),{x:6,y:8})
})
