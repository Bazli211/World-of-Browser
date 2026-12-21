import {data,dist} from '../src/regions.ts'
// Identical hunt policy for the eight starting builds. Stop at the first title.
import {createWorld,tick,player,trial,upgrade} from '../src/engine.ts'
import assert from 'node:assert/strict'
const report=[]
for(const [race,faction] of data.factions.entries())for(const [affinity,element] of data.elements.entries()){
  const eligible=[],reigns=[]
  for(let seed=1;seed<=16;seed++){
    const w=createWorld(seed,'Rowan',race,affinity),h=player(w)
    let prey
    while(w.tick<1800 && !h.wins){
      if(!prey||prey.spawn)prey=w.regions[0].beasts.filter(b=>!b.spawn).sort((a,b)=>dist(a,h)-dist(b,h))[0]
      tick(w,{prey:prey?.id,attack:true,burst:!!prey&&dist(prey,h)<=3})
      if(h.points)upgrade(h,h.power<4?'power':'guard')
      if(h.level>=3){
        if(eligible.length<seed)eligible.push(w.tick/10)
        trial(w,h)
      }
    }
    assert.ok(h.wins>0,'No title for seed '+seed+' '+faction.name+' '+element.name)
    reigns.push(w.tick/10)
  }
  const median=values=>{
    values.sort((a,b)=>a-b)
    return Number(((values[7]+values[8])/2).toFixed(2))
  }
  report.push({race:faction.name,element:element.name,level3Seconds:median(eligible),titleSeconds:median(reigns),maxTitleSeconds:Math.max(...reigns)})
}
console.table(report)
