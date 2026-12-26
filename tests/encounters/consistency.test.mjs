import test from 'node:test'
import assert from 'node:assert/strict'
import {modules} from './stops.mjs'
import {sample} from './transitions.mjs'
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
