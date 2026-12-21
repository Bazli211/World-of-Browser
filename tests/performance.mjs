import {createWorld,install,tick,switchHero} from '../src/engine.ts'
import {bundled} from '../src/regions.ts'
import {decode} from '../src/storage.ts'
import assert from 'node:assert/strict'
const report=[]
function stats(times){
  times.sort((a,b)=>a-b)
  return [0.5,0.95].map(f=>+times[Math.ceil(times.length*f)-1].toFixed(3))
}
for(const total of [1,2]){
  const simulation=[],restore=[]
  let bytes=0
  for(let seed=1;seed<=5;seed++){
    let w=createWorld(seed,'Rowan',0,0)
    if(total===2)install(w,bundled)
    switchHero(w,{name:'Mira',race:1,affinity:2},'auto')
    for(let i=0;i<41;i++){
      const t=performance.now()
      for(let j=0;j<100;j++)tick(w)
      const end=performance.now()
      const raw=JSON.stringify(w)
      w=decode(raw)
      const saved=performance.now()
      if(i>0){simulation.push((end-t)/100);restore.push(saved-end)}
      bytes=Math.max(bytes,Buffer.byteLength(raw))
    }
    if(total===2)assert.ok(w.heroes[0].visits>1)
  }
  const [tickMedian,tickP95]=stats(simulation),[reloadMedian,reloadP95]=stats(restore)
  report.push({regions:total,batches:simulation.length,tickMedian,tickP95,reloadMedian,reloadP95,bytes})
}
console.log('Milliseconds per tick (100-tick batches), JSON encode + checked reload, largest save in bytes')
console.table(report)
