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
