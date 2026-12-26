import test from 'node:test'
import assert from 'node:assert/strict'
import {journey} from './survey.mjs'
import {modules} from './stops.mjs'
import {steer} from '../../src/steering.ts'
import {closeCrossings} from '../../src/generated.ts'
import {sample} from './transitions.mjs'

const e=await modules()
for(const [mode,seeds] of [['walk',[18,24,105,415,509,605]],['detour',[116,206,216,307,512,608,616]]]){
  test('Peaceful '+mode+' can pass moving occupants and get home',()=>{
    assert(!process.env.PLAIN,'Requires the combat observer')
    const prior=process.env.WOB_WATCH
    try{
      process.env.WOB_WATCH='1'
      for(const seed of seeds){
        const row=journey(seed,mode,'encounters')
        assert.equal(row.pause,undefined,'seed '+seed+' '+JSON.stringify(row.pause))
        assert(row.arrival&&row.home&&row.complete)
        assert.equal(row.falls,0)
        assert.equal(row.actors[1]?.kills??0,0)
      }
    }finally{
      if(prior===undefined)delete process.env.WOB_WATCH
      else process.env.WOB_WATCH=prior
    }
  })
}

test('A real obstruction can change a walk. Space alone cannot, even beside a blocker',async()=>{
  const w=await e.decode(sample('east-11')),h=e.player(w),r=w.regions[1]
  const index=e.ground(r),goal=index.sites.find(t=>t.name==='Sun Spire')
  const position={x:h.x,y:h.y},next={...w,tick:h.move}
  const pick=()=>{
    const a=steer(next,r,h,{goal,attack:true}),b=steer(next,r,h,{goal,attack:false})
    assert.deepEqual(a,{...b,attack:true})
    return {x:h.x+a.dx,y:h.y+a.dy}
  }
  const forward=pick(),b=r.beasts[0],before={x:b.x,y:b.y}
  Object.assign(b,forward)
  const detour=pick()
  assert.notDeepEqual(forward,detour)
  assert.equal(e.dist(h,detour),1)
  assert(e.open(r,detour)&&!e.occupant(r,detour))
  Object.assign(b,before)
  assert.deepEqual(pick(),forward)
  const watch=e.trailWatch()
  closeCrossings(w,r,index.sites.filter(t=>t.kind==='bridge').map(t=>t.id))
  for(let i=0;i<30;i++)e.tick(w,{goal,attack:i%2===0})
  assert.equal(e.dist(h,position),0)
  assert.match(watch.observe(w,goal),/closed/)
  closeCrossings(w,r,[])
  assert.equal(watch.observe(w,goal),undefined)
  for(let i=0;i<6;i++)e.tick(w,{goal,attack:i%2!==0})
  assert(e.dist(h,position)>0)
})
