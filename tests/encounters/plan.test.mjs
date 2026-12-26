import {test} from 'node:test'
import assert from 'node:assert/strict'
import {prepareFrontier} from '../../src/frontier.ts'
import {landscape} from '../../src/landscape.ts'
import {reader,ground,landing,dist} from '../../src/regions.ts'
import {propose} from '../../src/encounters.ts'
import {closeCrossings} from '../../src/generated.ts'

function fixture(seed,size){
  const d=prepareFrontier(seed,size,'Rowan',0,0,false,'legacy')
  while(!d.stage.slice()){}
  const w=d.finish()
  return {w,r:w.regions[1],p:landscape(seed,size,size)}
}
for(const size of [128,256,1000])test('Deterministic draft, unaffected roster and protected sites '+size,()=>{
  const counts={},rejects={}
  let missing=0,fallback=0
  for(let seed=1;seed<=24;seed++){
    const {w,r,p}=fixture(seed,size),before=JSON.stringify(w)
    const a=propose(w,r,p,size===1000,(_,why)=>rejects[why]=(rejects[why]??0)+1)
    assert(a)
    ground(r).router.evict()
    assert.deepEqual(propose(w,r,p,size===1000),a)
    assert.equal(JSON.stringify(w),before)
    assert.equal(a.points.length,16)
    fallback+=a.fallback
    for(const [i,t] of a.points.entries()){
      assert(landing(r,t))
      assert(a.points.every((q,k)=>i===k||dist(t,q)>1))
      if(size!==128)assert(p.sites.every(s=>dist(t,s)>=(s.kind==='habitat'?5:7)))
      else assert(!dist(t,r.beasts[i]))
    }
    for(const s of a.slots){
      if(!s.matched)missing++
      counts[s.zone]=(counts[s.zone]??0)+1
    }
    if(seed===1)console.log('G2_TILE_MAP',size,a.points)
  }
  console.log('G2_PLAN',JSON.stringify({size,counts,rejects,missing,fallback}))
})
test('Closed lanes, paid shots, missing terrain and deterministic retry',()=>{
  const {w,r,p}=fixture(21,256)
  closeCrossings(w,r,[p.sites.find(s=>s.kind==='bridge').id])
  const first=propose(w,r,p).points[0]
  r.bolts.push({path:[first],target:1,owner:1,origin:p.entry})
  const before=JSON.stringify(w),expected=propose(w,r,p)
  assert(expected.points.every(q=>dist(q,first)>1))
  const original=r[reader]
  for(const offset of [1,7,24,80]){
    let n=0
    r[reader]=Object.assign((x,y)=>++n===offset?undefined:original(x,y),{ground:original.ground})
    assert.throws(()=>propose(w,r,p),/unavailable/)
    r[reader]=original
    assert.equal(JSON.stringify(w),before)
    assert.deepEqual(propose(w,r,p),expected)
  }
})
