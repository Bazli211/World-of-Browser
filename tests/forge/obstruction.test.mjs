import test from 'node:test'
import assert from 'node:assert/strict'
import {engine} from './control.mjs'

test('A genuine North Bridge stop survives the migration and a short retreat works',async()=>{
  const e=await engine('.')
  const d=e.prepareFrontier(1506,256,'Rowan',0,0,false)
  while(!d.stage.slice()){}
  let w=d.finish()
  const watch=e.trailWatch(),home=w.regions[0].id,visits=[],warnings=[]
  for(let step=1;step<=1652;step++){
    const r=w.regions[1],h=e.player(w)
    const goal=e.ground(r).sites.find(s=>s.id==='wob.frontier:'+['bridge-0','pass-0','hollow','spire'][visits.length])
    const cmd=h.regionId!==r.id?{travel:r.id}:!goal||step>=372&&step<=374?{travel:home}:{goal}
    e.tick(w,cmd)
    if(step===343)assert(!e.occupant(r,goal))
    if(step>=344&&step<=371)assert.equal(e.occupant(r,goal)?.id,5)
    if(h.regionId!==r.id){
      if(visits.length)break
      continue
    }
    e.signpost(r,h)
    if(goal&&!e.dist(h,goal)){visits.push(step);watch.reset();continue}
    const message=watch.observe(w,cmd.goal,cmd.travel)
    if(message){
      warnings.push(step)
      assert.match(message,/occupies/)
      watch.reset()
      w=await e.decode(await e.encode(w))
    }
  }
  assert.deepEqual(warnings,[371])
  assert.deepEqual(visits,[396,492,564,844])
  const h=e.player(w)
  assert.deepEqual([w.tick,h.regionId,h.kills,h.falls,h.hp],[1652,home,0,0,41])
})
