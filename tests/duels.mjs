// Equal level, equal budget. Swap the same opponents between challenger and incumbent.
import {createWorld,command,trial,tick,maxHP,switchHero} from '../src/engine.ts'
import {ring,challenge,fight} from '../src/arena.ts'
import {decode} from '../src/storage.ts'
import assert from 'node:assert/strict'

const builds=[
  {path:'fury',active:['lance','storm','wave'],trait:'edge'},
  {path:'ward',active:['veil','block','wave'],trait:'hide'},
  {path:'fury',active:['block','lance','wave'],trait:'echo'}
]
function train(w,h,i){
  const {path,active,trait}=builds[i],run=c=>assert.ok(command(w,h,c),c)
  Object.assign(h,{level:24,points:23,reinforcement:3,mastery:80})
  run(path)
  for(const key of ['wave',active.includes('lance')?'lance':'block',trait,...active]){
    const id='wob.base:'+key
    while(command(w,h,'learn:'+id)){}
    assert.ok(h.build.ranks[id])
  }
  for(const [slot,id] of [...active,trait].entries())run('slot:'+slot+':wob.base:'+id)
  while(h.points)run(h.power<4?'power':'guard')
  h.hp=maxHP(h)
  assert.equal(h.points,0)
}

// Arena movement uses tick modulo 37 and 7, which repeat together every 259 ticks.
// Retain the original full-world schedule for comparison and save/reload coverage.
const starts=[0,11,22,33],period=37*7,controls=new Map()
const score=()=>({games:0,builds:[0,0,0],played:[0,0,0],elements:[0,0,0,0],races:[0,0],
  direct:[0,0],same:[0,0],identities:[0,0],defenses:0,timeouts:0,replays:0})
const original=score(),swapped=score(),full=[score(),score()],combined=score()
function count(s,base,assignment,incumbent,winner,duration){
  const hero=base.heroes[winner-1]
  assert.ok(winner===1||winner===2)
  s.games++
  for(const build of assignment)s.played[build]++
  s.builds[assignment[winner-1]]++
  s.elements[hero.affinity]++
  s.races[hero.race]++
  const pair=base.heroes[0].race===base.heroes[1].race?s.same:s.direct
  pair[hero.race]++
  s.identities[winner-1]++
  if(winner===incumbent)s.defenses++
  if(duration>=ring.duration)s.timeouts++
}
function worldTrial(base,assignment,incumbent,start,expected,stats){
  const w=structuredClone(base)
  w.tick=start
  assert.ok(trial(w,w.heroes[incumbent-1])&&trial(w,w.heroes[2-incumbent]))
  assert.equal(w.duels.length,1)
  let copy
  while(w.duels.length){
    if(w.duels[0].age===9&&start===0){copy=decode(JSON.stringify(w));stats.replays++}
    tick(w)
    if(copy)tick(copy)
  }
  if(copy)assert.deepEqual(copy,w)
  const winner=w.crowns[base.heroes[0].faction]
  assert.equal(winner,expected,'arena and full simulation disagree')
  count(stats,base,assignment,incumbent,winner,w.tick-start)
}
for(let a=0;a<3;a++)for(let b=a+1;b<3;b++)
for(let x=0;x<8;x++)for(let y=0;y<8;y++)for(const swap of [0,1]){
  const base=createWorld(2026,'Reed',x>>2,x%4),[left,right]=base.heroes
  Object.assign(right,{race:y>>2,affinity:y%4,faction:left.faction})
  assert.ok(switchHero(base,{name:'Tern',race:1,affinity:0},'auto'))
  const assignment=swap?[b,a]:[a,b]
  train(base,left,assignment[0]);train(base,right,assignment[1])
  // Only the duel, world time and equipped skill timers advance in the isolated sweep.
  const arena=structuredClone(base)
  for(let start=0;start<period;start++)for(const incumbent of [2,1]){
    arena.tick=start
    for(const h of arena.heroes.slice(0,2)){
      h.build.ready={};h.build.block=0;h.build.veil=0
    }
    const d=challenge(arena.heroes[2-incumbent],arena.heroes[incumbent-1])
    let winner=0
    while(!winner){arena.tick++;winner=fight(arena,d,controls)}
    count(full[swap],base,assignment,incumbent,winner,d.age)
    count(combined,base,assignment,incumbent,winner,d.age)
    if(starts.includes(start))worldTrial(base,assignment,incumbent,start,winner,swap?swapped:original)
  }
}
function check(label,s,total){
  const rates=(values,n)=>values.map(v=>(100*v/n).toFixed(2)+'%')
  console.log(label,JSON.stringify({...s,directRate:rates(s.direct,total/2),buildRate:rates(s.builds,total*2/3)}))
  assert.equal(s.games,total)
  assert.equal(s.timeouts,0)
  assert.deepEqual(s.played,[total*2/3,total*2/3,total*2/3])
  assert.deepEqual(s.same,[total/4,total/4])
  assert.equal(s.direct[0]+s.direct[1],total/2)
  for(const vs of [s.races,s.elements,s.builds,s.identities])assert.equal(vs.reduce((a,b)=>a+b),total)
  // Keep the previous share-of-all-wins checks. Build win rates above use appearances.
  for(const v of s.builds)assert.ok(v>=total*.24&&v<=total*.42)
  for(const v of s.elements)assert.ok(v>=total*.17&&v<=total*.33)
  for(const v of [...s.races,s.defenses])assert.ok(v>=total*.44&&v<=total*.56)
}
console.log('Order: Human / Demon, Keen Edge / Iron Skin / Quickening, Fire / Water / Earth / Air')
check('World original',original,1536)
check('World swapped',swapped,1536)
assert.ok(original.replays>300&&swapped.replays>300)
check('Arena original',full[0],99456)
check('Arena swapped',full[1],99456)
check('Arena combined',combined,198912)
// Same-race wins cannot dilute this gate. Use both identities and all start phases.
for(const v of combined.direct)assert.ok(v>=99456*.44&&v<=99456*.56)
