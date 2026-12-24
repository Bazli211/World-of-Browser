// A test-only snapshot. No generated save format or persistent reader.
import assert from 'node:assert/strict'
import {tick} from '../../src/engine.ts'
import {reader,ground} from '../../src/regions.ts'
import {stageRegion,closeCrossings} from '../../src/generated.ts'
import {island} from './island.mjs'

export function rebuild(scene,reattach=false,terrain=scene.p){
  const before=JSON.stringify(scene.w)
  const w=JSON.parse(before),r=w.regions[1]
  if(reattach){
    const fresh=island(scene.p.seed,{howler:!!scene.boss,east:!scene.boss&&r.pack.region.camps[0].x===70})
    r[reader]=fresh.r[reader]
    if(r.roadblocks)closeCrossings(w,r,r.roadblocks)
  }else{
    const stage=stageRegion(w,r,terrain)
    while(!stage.slice()){}
    stage.commit()
  }
  assert.notEqual(ground(w.regions[1]),ground(scene.r))
  assert.equal(JSON.stringify(w),before)
  return w
}
export function advanceAndCompare(scene){
  const {w,r}=scene,at=w.tick,clock=r.clock,closed=r.roadblocks?.slice()
  const copies=[rebuild(scene),rebuild(scene,true)]
  const fx=tick(w)
  // Success is required on the very first attempt with the closure intact.
  assert.deepEqual([w.tick,r.clock,r.roadblocks],[at+1,clock+1,closed])
  for(const copy of copies){
    ground(copy.regions[1]).router.evict()
    assert.deepEqual(tick(copy),fx)
    assert.equal(JSON.stringify(copy),JSON.stringify(w))
  }
  return fx
}
