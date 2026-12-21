import {createWorld,install,trial,tick,switchHero} from '../src/engine.ts'
import {bundled} from '../src/regions.ts'
import assert from 'node:assert/strict'
let total=0,latest=0
for(let seed=1;seed<=16;seed++){
  const w=createWorld(seed,'Rowan',0,seed%4)
  install(w,bundled)
  const [former,rival]=w.heroes
  Object.assign(rival,{level:3,points:2})
  assert.ok(trial(w,rival))
  assert.ok(switchHero(w,{name:'Mira',race:1,affinity:2},'auto'))
  while(w.tick<60000&&!former.wins)tick(w)
  if(former.wins){
    assert.equal(w.crowns[0],former.id)
    assert.ok(former.kills>0)
    latest=Math.max(w.tick,latest);total++
  }
}
console.log({incumbentsDisplaced:total,worlds:16,lastWinTick:latest})
assert.equal(total,16)
