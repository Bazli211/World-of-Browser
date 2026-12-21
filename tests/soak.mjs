import {createWorld,tick,switchHero,player,open,day} from '../src/engine.ts'
import {decode} from '../src/storage.ts'
import assert from 'node:assert/strict'
const ticks=Number(process.argv[2]||6000)
let crowns=0,kills=0,size=0,first=[]
for(let seed=1;seed<=16;seed++){
  let w=createWorld(seed,'Rowan',seed%2,seed%4)
  switchHero(w,{name:'Mira',race:1-seed%2,affinity:(seed+1)%4},'auto')
  let crowned=false
  for(let i=1;i<=ticks;i++){
    tick(w)
    if(!crowned && w.crowns.some(Boolean)){first.push(i/10);crowned=true}
    if(i%100===0) {
      assert.equal(w.heroes.filter(h=>h.mode==='active').length,1)
      assert.ok(w.heroes.every(h=>open(w,h)))
      const raw=JSON.stringify(w)
      size=Math.max(size,raw.length)
      w=decode(raw)
    }
  }
  assert.equal(player(w).kills,0)
  assert.equal(player(w).level,1)
  assert.ok(w.crowns.every(Boolean))
  if(w.heroes[0].wins)crowns++
  kills+=w.heroes[0].kills
}
first.sort((a,b)=>a-b)
console.log({worlds:16,ticksPerWorld:ticks,formerRulers:crowns,formerHeroKills:kills,firstCrownSeconds:first,largestSaveChars:size})
