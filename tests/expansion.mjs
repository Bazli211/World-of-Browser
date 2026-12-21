// Fresh heroes, no granted levels, ranks or equipment. Run the Wayfarer review
// alongside the original two-region soak so the unexpanded baseline stays useful.
import assert from 'node:assert/strict'
import {createWorld,install,switchHero,tick,player} from '../src/engine.ts'
import {bundled} from '../src/regions.ts'
import {decode,stagePack} from '../src/storage.ts'
import way from '../content/packs/wayfarer.json' with {type:'json'}

const echo='wob.base:echo',tide='wob.wayfarer:tide'
const totals={worlds:16,ticks:0,heroes:0,quickening:0,crosswind:0,equipped:0,cast:0,maxRank:0,restores:0,replays:0}
for(let seed=1;seed<=totals.worlds;seed++){
  let w=createWorld(seed,'Rowan',seed%2,seed%4)
  install(w,bundled)
  w=stagePack(w,way)
  assert.ok(switchHero(w,{name:'Mira',race:1-seed%2,affinity:(seed+1)%4},'auto'))
  let replay,until=0
  const ordered=new Set()
  for(let i=1;i<=60000;i++){
    tick(w);totals.ticks++
    if(replay){
      tick(replay)
      if(i===until){assert.deepEqual(replay,w);replay=undefined;totals.replays++}
    }
    for(let j=0;j<3&&ordered.size<3;j++){
      const h=w.heroes[j]
      if(!ordered.has(h.id)&&h.build.ranks[echo]){
        assert.equal(h.build.ranks[tide],undefined)
        ordered.add(h.id)
        if(!until){replay=decode(JSON.stringify(w));until=i+500}
      }
    }
    if(i%1000===0){w=decode(JSON.stringify(w));totals.restores++}
  }
  assert.equal(ordered.size,3,'unassisted prerequisites in world '+seed)
  assert.equal(player(w).level,1)
  for(const h of w.heroes.slice(0,3)){
    assert.equal(h.mode,'auto')
    totals.heroes++
    if(h.build.ranks[echo])totals.quickening++
    if(h.build.ranks[tide])totals.crosswind++
    if(h.build.slots.includes(tide))totals.equipped++
    // Only a successful cast writes the skill's persisted cooldown.
    if(h.build.ready[tide]>0)totals.cast++
    if(h.build.ranks[tide]===2)totals.maxRank++
  }
}
console.log('Wayfarer',JSON.stringify(totals))
assert.equal(totals.heroes,48)
assert.equal(totals.replays,16)
for(const stat of ['quickening','crosswind','equipped','cast','maxRank'])assert.equal(totals[stat],48,stat)
