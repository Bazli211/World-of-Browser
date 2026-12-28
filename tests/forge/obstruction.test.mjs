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

test('Only the destination can improve on one step. Check occupancy again on retry.',async()=>{
  const e=await engine('.')
  for(const size of [128,256,1000]){
    const d=e.prepareFrontier(1,size,'Rowan',0,0,false)
    while(!d.stage.slice()){}
    const grid=d.finish().regions[1],index=e.ground(grid)
    let count=0
    for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
      const a={x:14,y:8},b={x:14+dx,y:8+dy}
      if(!index.same(a,b))continue
      for(const [from,to] of [[a,b],[b,a]]){
        const visits=[]
        assert.equal(index.step(from,to,q=>{visits.push(q);return true}),undefined)
        assert.deepEqual(visits,[to])
        assert.deepEqual(index.step(from,to,()=>false),to)
        assert.throws(()=>index.step(from,to,()=>{throw Error('interrupted')}),/interrupted/)
        count++
      }
    }
    assert(count>=4)
  }
})
