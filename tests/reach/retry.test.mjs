import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,tick,switchHero} from '../../src/engine.ts'
import {reader} from '../../src/regions.ts'
import {plan,cell} from '../../tools/f05c/region.mjs'
import {finish,prepare} from './fixtures.mjs'

// Test snapshots only. Never send oversized grids through the legacy decoder.
for(const kind of ['placement','seam','second seat','impact','unfinished index']){
  test('missing generated data at '+kind+' preserves the entire step',()=>{
    const p=plan(21,64),w=createWorld(p.seed,'Ira',0,3),h=w.heroes[0],r=w.regions[0]
    for(const other of w.heroes.slice(1))other.mode='dormant'
    Object.assign(r,{width:64,height:64,terrain:[]})
    Object.assign(h,{x:31,y:8})
    for(const b of r.beasts)Object.assign(b,{hp:0,spawn:100})
    let action={dx:1}
    const guests=new Map()
    if(kind==='placement'){
      action={}
      r.beasts[0].spawn=1
    }
    if(kind==='second seat'){
      switchHero(w,{name:'Bo',race:1,affinity:0},'auto')
      // Guest #1 acts before active #4. Its killing burst must roll back too.
      Object.assign(w.heroes[3],{x:31,y:8})
      Object.assign(h,{x:6,y:8})
      Object.assign(r.beasts[0],{hp:1,spawn:0,x:7,y:8,move:100,strike:100})
      guests.set(1,{burst:true})
    }
    if(kind==='impact'){
      Object.assign(h,{x:30,y:8})
      Object.assign(r.beasts[0],{hp:32,spawn:0,x:31,y:8,move:100,strike:100})
      action={attack:true}
    }
    if(kind==='seam')action={goal:{x:34,y:8}}
    const before=JSON.stringify(w),snapshot=()=>JSON.parse(before)
    const expected=snapshot()
    const attach=(world,read)=>{
      const g=prepare(p,'sparse',undefined,read)
      world.regions[0][reader]=Object.assign(read,{ground:g})
      return g
    }
    const good=(x,y)=>cell(p,x,y)
    finish(attach(expected,(x,y)=>good(x,y)))
    const fx=tick(expected,action,guests)
    let offline=true,n=0
    const g=attach(w,(x,y)=>{
      if(offline&&(kind==='placement'||x>=32)){
        n++
        assert.equal(JSON.stringify(w),before)
        return undefined
      }
      return good(x,y)
    })
    if(kind!=='unfinished index')finish(g)
    for(let i=0;i<2;i++){
      assert.throws(()=>tick(w,action,guests),/unavailable/)
      assert.equal(JSON.stringify(w),before)
      assert.equal(w.heroes[0],h)
      assert.equal(w.regions[0],r)
    }
    assert.equal(n,kind==='unfinished index'?0:2)
    offline=false;finish(g)
    const restored=snapshot()
    finish(attach(restored,good))
    for(const trial of [w,restored]){
      assert.deepEqual(tick(trial,action,guests),fx)
      assert.equal(JSON.stringify(trial),JSON.stringify(expected))
      structuredClone(trial)
    }
    if(kind==='second seat')assert.equal(h.kills,1)
    if(kind==='impact')assert.equal(h.mastery,1)
  })
}
