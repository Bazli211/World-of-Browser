import {test} from 'node:test'
import assert from 'node:assert/strict'
import {prepareFrontier,signpost} from '../../src/frontier.ts'
import {trailWatch,siteList} from '../../src/trails.ts'
import {player,tick} from '../../src/engine.ts'
import {ground} from '../../src/regions.ts'
import {closeCrossings} from '../../src/generated.ts'

test('G4 signs, personal visits, interrupted travel and closures',()=>{
  const draft=prepareFrontier(1,128,'Rowan',0,0)
  while(!draft.stage.slice()){}
  const w=draft.finish(),h=player(w),r=w.regions[1]
  for(let i=0;i<11;i++)tick(w,{travel:r.id})
  const list=()=>siteList(w,s=>s,id=>id)
  const bridge=ground(r).sites.find(s=>s.kind==='bridge')
  assert.match(list(),/North Bridge/)
  assert.equal(signpost(r,h),undefined)
  assert.doesNotMatch(list(),/✓ North Bridge/)
  const watch=trailWatch()
  closeCrossings(w,r,[bridge.id])
  assert.match(watch.observe(w,bridge),/closed/)
  assert.match(list(),/North Bridge.*?Closed/)
  closeCrossings(w,r,[])
  const b=r.beasts.find(b=>!b.spawn)
  for(let n=0;n<24;n++)assert.equal(watch.observe(w,b),undefined)
  assert.match(watch.observe(w,b),/creature/)
  watch.reset()
  assert.equal(watch.observe(w,b),undefined)
  for(let i=0;i<400&&!signpost(r,h);i++)tick(w,{goal:bridge,attack:true})
  assert.match(list(),/✓ North Bridge/)
  assert.equal(signpost(r,h),undefined)
  assert.equal(h.notes.visited.filter(id=>id===bridge.id).length,1)
})
