import {legacy as asOld,historical} from '../forge/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as current from '../../src/engine.ts'
import {compare,fresh,old,shot} from './reference.mjs'

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
test('B0 reports the first divergence including both commands',()=>{
  const pair=compare(fresh())
  pair.world.heroes[0].gold++
  assert.throws(()=>pair.step({dx:1},new Map([[2,{dy:1}]])),
    /seed 42 tick 1 region wob.base:vale commands .*dx.*2.*dy.*first difference world.heroes.0.gold/)
})
test('B0 seed 42 crosses four seams and returns to Vale twice with identical outcomes',()=>{
  for(const reload of [false,true]){
    const w=fresh(),r=w.regions[1],h=old.player(w)
    assert.deepEqual([r.beasts.length,r.rng],[40,2627359442])
    assert.equal(hash(r.beasts),'7863642b101adeea0d9c297af966d3be4ba7c94cef64e11bfb722b288796c62f')
    const pair=compare(w,fresh(current)),crossings=[]
    for(let i=0;i<12;i++)pair.step({travel:r.id})
    assert.deepEqual([h.regionId,h.x,h.y],[r.id,3,24])
    for(const dx of [1,-1]){
      for(let i=0;i<146;i++){
        const x=h.x
        pair.step({dx,attack:true})
        if(x>>5!==h.x>>5){
          crossings.push([w.tick,x,h.x])
          if(reload)pair.reload()
        }
      }
      assert.deepEqual([h.x,h.y,h.level,h.kills],dx===1?[76,24,3,8]:[3,24,4,15])
    }
    assert.deepEqual(crossings,[[69,31,32],[133,63,64],[183,64,63],[247,32,31]])
    pair.step({travel:'wob.base:vale'})
    assert.deepEqual([w.tick,h.regionId,h.x,h.y,h.kills],[305,'wob.base:vale',10,10,15])
    assert.equal(hash(asOld(pair.world)),'d60fd72866ae967c58301cc575df9dfca3652a8698067be4f357691083e7a456')
  }
})
test('B0 eight bolts across seams and water survive a mid-flight reload',()=>{
  for(const [x,y,u,v] of [[30,24,34,24],[62,24,66,24],[10,30,10,34],[38,25,43,25]]){
    for(const points of [[x,y,u,v],[u,v,x,y]]){
      const w=shot(...points),pair=compare(w),fx=pair.step({prey:0})
      pair.reload()
      for(let i=0;i<5;i++)fx.push(...pair.step())
      const h=old.player(w)
      assert.deepEqual([fx.filter(f=>f.kind==='bolt').length,fx.filter(f=>f.kind==='hit').length,
        h.kills,h.xp,old.region(w).bolts.length],[y===25?5:4,1,1,20,0])
    }
  }
})
