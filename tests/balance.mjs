// Swap species at each starting camp while keeping faction, seed, rivals and location fixed.
// Compare ranged pursuit with a policy that moves into melee before firing.
import {data,dist,nextStep} from '../src/regions.ts'
import {createWorld,tick,player,upgrade} from '../src/engine.ts'
import assert from 'node:assert/strict'
const report=[]
for(const policy of ['range','close'])for(const camp of [0,1])for(const race of [0,1]){
  const times=[]
  for(let element=0;element<4;element++)for(let seed=1;seed<=16;seed++){
    const w=createWorld(seed,'Rowan',camp,element),h=player(w),r=w.regions[0]
    h.race=race
    assert.equal(h.homeCamp,camp)
    let prey
    while(w.tick<1800&&h.level<3){
      if(!prey||prey.spawn)prey=r.beasts.filter(b=>!b.spawn).sort((a,b)=>dist(a,h)-dist(b,h))[0]
      const approach=policy==='close'&&prey&&dist(h,prey)>1
      const step=approach&&nextStep(r,h,prey)
      tick(w,step?{dx:step.x-h.x,dy:step.y-h.y}:{prey:prey?.id,attack:true,burst:!!prey&&dist(prey,h)<=3})
      if(h.points)upgrade(h,'power')
    }
    assert.ok(h.level>=3)
    times.push(w.tick/10)
  }
  times.sort((a,b)=>a-b)
  report.push({policy,camp,race:data.factions[race].name,scenarios:times.length,medianSeconds:((times[31]+times[32])/2).toFixed(2),maxSeconds:times.at(-1)})
}
console.table(report)
