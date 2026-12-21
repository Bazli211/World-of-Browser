import {expanded,simulate} from './world-chain.mjs'
import assert from 'node:assert/strict'
for(const branching of [false,true]){
  const {w,actors,restores,largest}=simulate(expanded(2026,branching),60000,100)
  console.log({layout:branching?'branches':'chain',ticks:w.tick,restores,largest,actors})
  assert.equal(restores,600)
  for(const a of actors){
    assert.equal(a.regions,8)
    assert.ok(a.kills>0)
  }
  for(const h of w.heroes.slice(0,3))assert.equal(h.exploration.stays.length,8)
}
