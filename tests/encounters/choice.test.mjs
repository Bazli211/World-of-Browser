import test from 'node:test'
import assert from 'node:assert/strict'
import {tick,player} from '../../src/engine.ts'
import {dist,ground,reader} from '../../src/regions.ts'
import {prepareFrontier,signpost} from '../../src/frontier.ts'
import {trailWatch} from '../../src/trails.ts'
import {closeCrossings} from '../../src/generated.ts'

function start(seed){
  const d=prepareFrontier(seed,256,'Rowan',0,0)
  while(!d.stage.slice()){}
  const w=d.finish(),r=w.regions[1],h=player(w)
  while(w.tick<50&&h.regionId!==r.id)tick(w,{travel:r.id})
  assert.equal(h.regionId,r.id)
  return {w,r,h,site:k=>ground(r).sites.find(s=>s.id==='wob.frontier:'+k)}
}
test('Walk around the northern approach using the central signs without a kill',()=>{
  const {w,r,h,site}=start(1)
  const waypoints=['alder','bridge-1','pass-1','spire','pass-2','bridge-2'].map(site)
  const record=[],watch=trailWatch()
  let firstWound=0
  while(w.tick<4000&&h.regionId===r.id){
    const input=waypoints.length?{goal:waypoints[0]}:{travel:w.regions[0].id}
    const effects=tick(w,input)
    if(effects.some(e=>e.kind==='wound'&&!dist(e,h)))firstWound||=w.tick
    assert.equal(h.kills+h.falls,0)
    assert.equal(watch.observe(w,input.goal,input.travel),undefined)
    signpost(r,h)
    if(waypoints.length&&!dist(h,waypoints[0])){
      record.push([waypoints.shift().name,w.tick])
      watch.reset()
    }
  }
  assert.equal(h.regionId,w.regions[0].id)
  assert.equal(record.length,6)
  assert(h.notes.visited.includes(site('spire').id))
  console.log('G2_BYPASS',JSON.stringify({record,home:w.tick,firstWound,hp:h.hp}))
})
test('Close a bridge while travelling and pause a single blocked goal',()=>{
  const {w,r,h,site}=start(7),bridge=site('bridge-0'),goal=site('hollow'),watch=trailWatch()
  for(let i=0;i<32;i++)tick(w,{goal,attack:true})
  closeCrossings(w,r,[bridge.id])
  assert.match(watch.observe(w,bridge),/closed/)
  while(dist(h,goal)&&w.tick<4000)tick(w,{goal,attack:true})
  assert.equal(dist(h,goal),0)
  assert.equal(h.falls,0)
})
test('A pending projectile waits for its terrain and awards the same single kill on retry',()=>{
  const {w,r,h,site}=start(1),goal=site('spire'),input={goal,attack:true}
  while(w.tick<300&&!r.bolts.some(b=>b.owner===1))tick(w,input)
  const p=r.bolts.find(b=>b.owner===1).path[0],source=r[reader],before=JSON.stringify(w)
  r[reader]=Object.assign((x,y)=>x===p.x&&y===p.y?undefined:source(x,y),{ground:source.ground})
  assert.throws(()=>tick(w,input),/unavailable/)
  assert.equal(JSON.stringify(w),before)
  r[reader]=source
  while(!h.kills&&w.tick<300)tick(w,input)
  assert.equal(h.kills,1)
  const ref=start(1).w
  while(ref.tick<w.tick)tick(ref,input)
  assert.equal(JSON.stringify(w),JSON.stringify(ref))
})
