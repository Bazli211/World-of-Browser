// Synthetic networks reuse Ember's terrain under separate namespaces.
// Every child has its own gate. The only path between sibling branches passes through a parent.
import {createWorld,install,switchHero,tick,player,region} from '../src/engine.ts'
import {bundled,open,gates} from '../src/regions.ts'
import {decode} from '../src/storage.ts'
import assert from 'node:assert/strict'

export function expanded(seed=2026,branching=false){
  const w=createWorld(seed,'Sora',0,0)
  install(w,bundled)
  for(let i=2;i<8;i++){
    const parent=w.regions[branching?Math.floor(i/2):i-1]
    const p=JSON.parse(JSON.stringify(bundled).replaceAll('wob.ember','test.map'+i))
    p.region.name='Region '+i
    p.link.from=parent.id
    p.link.exit={x:branching&&i%2?18:10,y:8}
    p.requires[parent.pack.id]=parent.pack.version
    install(w,p)
  }
  switchHero(w,{name:'Mira',race:1,affinity:2},'auto')
  return w
}
export function simulate(w,count,saveEvery=0){
  const visits=w.heroes.slice(0,3).map(h=>new Set([h.regionId]))
  const last=w.heroes.map(h=>h.regionId)
  let restores=0,largest=0
  for(let i=1;i<=count;i++){
    tick(w)
    for(let j=0;j<3;j++){
      const h=w.heroes[j]
      if(h.regionId===last[j])continue
      const gate=gates(w.regions,last[j]).find(g=>g.to===h.regionId)
      assert.ok(gate&&open(region(w,h),h))
      assert.equal(h.x,gate.arrival.x);assert.equal(h.y,gate.arrival.y)
      visits[j].add(h.regionId);last[j]=h.regionId
    }
    if(saveEvery&&i%saveEvery===0){
      const raw=JSON.stringify(w)
      largest=Math.max(largest,Buffer.byteLength(raw))
      w=decode(raw);restores++
    }
  }
  return {w,restores,largest,actors:visits.map((s,i)=>{
    const h=w.heroes[i]
    return {name:h.name,total:h.visits,regions:s.size,kills:h.kills}
  })}
}
