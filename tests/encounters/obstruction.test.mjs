import test from 'node:test'
import assert from 'node:assert/strict'
import {modules,follow,fresh,saved} from './stops.mjs'
import {closeCrossings} from '../../src/generated.ts'
const e=await modules()

test('The traveller can evade the pursuing beast without attacking',()=>{
  const result=follow(e,fresh(e,17,256),'spire',false)
  assert(result.reached&&result.home&&!result.falls&&!result.kills&&!result.warning)
})

test('Closed and reopened detours, manual override, no path through a sealed river',async()=>{
  const w=await e.decode(saved('return-803')),r=w.regions[1],h=e.player(w)
  const west={travel:w.regions[0].id,attack:true}
  const bridges=e.ground(r).sites.filter(s=>s.kind==='bridge')
  closeCrossings(w,r,bridges.map(s=>s.id))
  const before=[h.x,h.y]
  for(let i=0;i<25;i++)e.tick(w,west)
  assert.deepEqual([h.x,h.y],before)
  assert.match(e.trailWatch().observe(w,undefined,west.travel),/closed/)
  closeCrossings(w,r,[bridges[0].id])
  for(let i=0;i<50;i++)e.tick(w,west)
  assert.notDeepEqual([h.x,h.y],before)
  closeCrossings(w,r,[])
  const p=e.neighbours(r,h).find(q=>!e.occupant(r,q))
  const manual={dx:p.x-h.x,dy:p.y-h.y}
  e.tick(w,manual);e.tick(w,manual)
  assert.equal(e.dist(h,p),0)
  for(let i=0;i<8;i++)e.tick(w)
  assert.equal(e.dist(h,p),0)
  assert(follow(e,w,'hollow',true).home)
})

test('A blocked sign is approachable but cannot be entered until the blocker clears',()=>{
  const w=fresh(e,21,256),h=e.player(w),r=w.regions[1]
  while(w.tick<11)e.tick(w,{travel:r.id})
  const goal={x:h.x+4,y:h.y},b=r.beasts[0]
  Object.assign(b,goal,{move:200,strike:200})
  const watch=e.trailWatch()
  let warning
  for(let i=0;i<40;i++){
    e.tick(w,{goal})
    assert(e.dist(h,b)>0)
    warning=watch.observe(w,goal)
  }
  assert.equal(e.dist(h,b),1)
  assert.match(warning,/creature/)
  b.x++
  e.tick(w,{goal})
  assert.equal(e.dist(h,goal),0)
})

test('Both human seats take ordinary routes across the river and back',async()=>{
  const d=e.prepareFrontier(207,256,'Rowan',0,0,true)
  while(!d.stage.slice()){}
  let w=d.finish()
  const done=[false,false],reached=[false,false]
  for(let i=0;i<2400&&!done.every(Boolean);i++){
    const r=w.regions[1],goal=e.ground(r).sites.find(s=>s.name==='High Hollow')
    const commands=[0,3].map((j,k)=>{
      const h=w.heroes[j]
      if(h.regionId!==r.id){
        if(reached[k]){done[k]=true;return {}}
        return {travel:r.id}
      }
      if(!e.dist(h,goal))reached[k]=true
      return reached[k]?{travel:w.regions[0].id,attack:true}:{goal,attack:true}
    })
    e.tick(w,commands[0],new Map([[4,commands[1]]]))
    if(i===699)w=await e.decode(await e.encode(w))
  }
  assert(done.every(Boolean))
  assert(!w.heroes[0].falls&&!w.heroes[3].falls)
})
