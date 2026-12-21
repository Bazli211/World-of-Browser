// Test the same synthetic networks before and after changing the simulation policy.
// Measure only the simulation loop. Progress counts belong to heroes outside the player's region.
import {expanded} from './world-chain.mjs'
import {tick,player} from '../src/engine.ts'
import assert from 'node:assert/strict'
const timings=[]
let kills=0,activeTicks=0,trips=0
for(const seed of [70,2026,3024]){
  const w=expanded(seed)
  const heroes=w.heroes.slice(0,3)
  for(let batch=0;batch<110;batch++){
    const start=performance.now()
    for(let i=0;i<100;i++){
      const prior=heroes.map(h=>h.kills)
      tick(w)
      for(const [j,h] of heroes.entries())if(h.regionId!==player(w).regionId){
        activeTicks++;kills+=h.kills-prior[j]
      }
    }
    if(batch>=10)timings.push((performance.now()-start)/100)
  }
  for(const h of heroes)trips+=h.visits
}
timings.sort((a,b)=>a-b)
assert.ok(kills>0&&trips>0)
console.log(JSON.stringify({regions:8,worlds:3,ticks:33000,activeTicks,kills,trips,
  medianMs:+timings[149].toFixed(5),p95Ms:+timings[284].toFixed(5)}))
