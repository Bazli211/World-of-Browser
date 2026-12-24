import {open,bundled} from '../src/regions.ts'
import {install,createWorld,tick,switchHero,player,region,day} from '../src/engine.ts'
import {decode} from '../src/storage.ts'
import assert from 'node:assert/strict'
const ticks=Number(process.argv[2]||60000)
let crowns=0,kills=0,size=0,first=[]
for(let seed=1;seed<=16;seed++){
  let w=createWorld(seed,'Rowan',seed%2,seed%4)
  install(w,bundled)
  switchHero(w,{name:'Mira',race:1-seed%2,affinity:(seed+1)%4},'auto')
  let crowned=false
  for(let i=1;i<=ticks;i++){
    tick(w)
    if(!crowned && w.crowns.some(Boolean)){first.push(i/10);crowned=true}
    if(i%100===0) {
      assert.equal(w.heroes.filter(h=>h.mode==='active').length,1)
      assert.ok(w.heroes.every(h=>open(region(w,h),h)))
      const raw=JSON.stringify(w)
      size=Math.max(size,raw.length)
      w=decode(raw)
    }
  }
  assert.equal(player(w).kills,0)
  assert.equal(player(w).level,1)
  assert.ok(w.crowns.every(Boolean))
  assert.ok(w.heroes[0].visits>=2)
  if(w.heroes[0].wins)crowns++
  kills+=w.heroes[0].kills
}
assert.equal(crowns,16)
first.sort((a,b)=>a-b)
console.log({worlds:16,ticksPerWorld:ticks,formerRulers:crowns,formerHeroKills:kills,firstCrownSeconds:first,largestSaveChars:size})
