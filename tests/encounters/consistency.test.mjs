import test from 'node:test'
import assert from 'node:assert/strict'
import {modules} from './stops.mjs'
import {buttons,sample} from './transitions.mjs'
import {steer} from '../../src/steering.ts'

const e=await modules()

test('Switching attack alone cannot change any of the 27 opening directions',async()=>{
  const w=await e.decode(sample('east-11')),h=e.player(w),r=w.regions[1]
  const goal=e.ground(r).sites.find(p=>p.name==='Sun Spire'),watch=e.trailWatch()
  const tiles=new Set([h.y*r.width+h.x])
  let ready=0
  while(w.tick<65){
    const attack=Math.floor((w.tick-11)/10)%2===0
    if(h.move<=w.tick+1){
      const next={...w,tick:w.tick+1}
      const a=steer(next,r,h,{goal,attack:true}),b=steer(next,r,h,{goal,attack:false})
      assert.deepEqual(a,{...b,attack:true})
      assert.equal(b.attack,false)
      assert.equal(Math.abs(a.dx)+Math.abs(a.dy),1)
      ready++
    }
    e.tick(w,{goal,attack})
    assert.equal(watch.observe(w,goal),undefined)
    tiles.add(h.y*r.width+h.x)
  }
  assert.equal(ready,27)
  assert.equal(tiles.size,28)
})

test('Both return strategies respect an occupied next tile with either button state',async()=>{
  const w=await e.decode(sample('east-11')),h=e.player(w),r=w.regions[1]
  for(let i=0;i<12;i++)e.tick(w,{dx:1})
  const travel=w.regions[0].id,next={...w,tick:h.move}
  const beast=r.beasts[0],original={x:beast.x,y:beast.y}
  for(const level of [1,2,12]){
    const hero={...h,level}
    const p=steer(next,r,hero,{travel})
    assert.equal(Math.abs(p.dx)+Math.abs(p.dy),1)
    Object.assign(beast,{x:h.x+p.dx,y:h.y+p.dy})
    const a=steer(next,r,hero,{travel,attack:true}),b=steer(next,r,hero,{travel,attack:false})
    assert.deepEqual(a,{...b,attack:true})
    assert.equal(b.attack,false)
    assert.notDeepEqual([a.dx,a.dy],[p.dx,p.dy])
    Object.assign(beast,original)
  }
})

test('The reviewed gate resets the button at the sign, but keeps the jitter sequence',()=>{
  const easts=buttons(e,301,'import'),continuous=buttons(e,301,10)
  for(let tick=11;tick<26;tick++){
    assert.equal(easts({tick},null,null,0),tick<21)
    assert.equal(continuous({tick},null,null,0),tick<21)
  }
  assert.equal(easts({tick:26},null,null,26),true)
  assert.equal(continuous({tick:26},null,null,26),false)
  // Seed 302 draws intervals of 11, 8 and 12 ticks. Interrupt its second
  // interval after a single tick. The first return interval must last 12.
  const jitter=buttons(e,302,'jitter')
  for(let i=0;i<12;i++)assert.equal(jitter({},null,null,0),i<11)
  for(let i=0;i<13;i++)assert.equal(jitter({},null,null,26),i<12)
})
