import {legacy as asOld,historical} from '../forge/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {fresh,modules} from './stops.mjs'

const e=await modules()
const digest=raw=>createHash('sha256').update(raw).digest('hex')
const before='297999f9e9d6ae38c5d09796e87ac345507bcb319acccc18d827a7c8f734bf5c'
const turn='b7f7ccb564e15ef2afeb6744afb8cd084b049d8cf9f7dd98d70502dcf952c6d4'

// One continuous command per leg. No reload or retry at promotion.
test('Central Bridge preserves the exact approach, promotion and first twelve reverse steps',async()=>{
  const w=fresh(e,1305,256),r=w.regions[1],h=e.player(w)
  const goal=e.ground(r).sites.find(s=>s.id==='wob.frontier:bridge-1')
  const watch=e.trailWatch(),travel=w.regions[0].id
  let entered,arrival,issue
  while(w.tick<569){
    const cmd=!entered?{travel:r.id}:arrival?{travel,attack:true}:{goal,attack:true}
    e.tick(w,cmd)
    if(h.regionId!==r.id){assert(!entered);continue}
    entered??=w.tick
    e.signpost(r,h)
    if(!arrival&&!e.dist(h,goal)){arrival=w.tick;watch.reset();continue}
    issue=watch.observe(w,cmd.goal,cmd.travel)
    if(w.tick===545){
      assert.deepEqual([h.x,h.y,h.level,h.hp,h.kills],[116,123,1,95,2])
      assert.equal(digest(historical(await e.encode(w))),before)
    }
    if(w.tick>=546){
      assert.deepEqual([h.x,h.y,h.level,h.hp,h.kills],[116-Math.floor((w.tick-545)/2),123,2,110,3])
    }
    if(issue)break
  }
  assert.deepEqual([entered,arrival,w.tick,h.falls],[11,517,569,0])
  assert.equal(digest(historical(await e.encode(w))),turn)
  assert(!r.beasts.some(b=>!b.spawn&&e.dist(b,h)<=14))
  assert.equal(issue,undefined)
  while(h.regionId===r.id&&w.tick<1000){
    e.tick(w,{travel,attack:true})
    if(h.regionId!==r.id)break
    e.signpost(r,h)
    assert.equal(watch.observe(w,undefined,travel),undefined)
  }
  assert.deepEqual([w.tick,h.regionId,h.falls],[989,travel,0])
  assert.equal(digest(historical(await e.encode(w))),'19460ca922bfbaed245efb85e2f4cac801e1025f16109eec27232fe73417e9c8')
})

test('Standing on the entrance without crossing regions still stops at observation 25',()=>{
  const w=fresh(e,1305,256),r=w.regions[1],h=e.player(w),home=w.regions[0].id
  for(let n=0;n<11;n++)e.tick(w,{travel:r.id})
  assert.equal(h.regionId,r.id)
  assert.equal(e.dist(h,e.gates(w.regions,r.id).find(g=>g.to===home)),0)
  for(let at=0;at<=25;at++){
    const watch=e.trailWatch()
    h.level=1
    for(let n=1;n<=25;n++){
      w.tick++
      if(n===at)h.level=2
      const issue=watch.observe(w,undefined,home)
      if(n<25)assert.equal(issue,undefined)
      else assert.match(issue,/blocked/)
    }
  }
})
