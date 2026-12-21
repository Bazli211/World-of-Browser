// Equal level, equal budget. Swap the same opponents between challenger and incumbent.
import {createWorld,command,trial,tick,maxHP,switchHero} from '../src/engine.ts'
import {ring} from '../src/arena.ts'
import {decode} from '../src/storage.ts'
import assert from 'node:assert/strict'

const builds=[
  {path:'fury',active:['lance','storm','wave'],trait:'edge'},
  {path:'ward',active:['veil','block','wave'],trait:'hide'},
  {path:'fury',active:['block','lance','wave'],trait:'echo'}
]
function train(w,h,i){
  const {path,active,trait}=builds[i],run=c=>assert.ok(command(w,h,c),c)
  Object.assign(h,{level:24,points:23,blade:3,mastery:80})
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
const wins=[0,0,0],elements=[0,0,0,0],races=[0,0]
let games=0,defenses=0,timeout=0,replays=0
for(let a=0;a<3;a++)for(let b=a+1;b<3;b++)
for(let x=0;x<8;x++)for(let y=0;y<8;y++)for(let phase=0;phase<4;phase++){
  const base=createWorld(2026,'Reed',x>>2,x%4),[left,right]=base.heroes
  Object.assign(right,{race:y>>2,affinity:y%4,faction:left.faction})
  assert.ok(switchHero(base,{name:'Tern',race:1,affinity:0},'auto'))
  base.tick=phase*11
  train(base,left,a);train(base,right,b)
  for(const reverse of [false,true]){
    const w=structuredClone(base),incumbent=w.heroes[+reverse]
    assert.ok(trial(w,incumbent)&&trial(w,w.heroes[1-Number(reverse)]))
    assert.equal(w.duels.length,1)
    let copy
    while(w.duels.length){
      if(w.duels[0].age===ring.duration-1)timeout++
      if(w.duels[0].age===9&&phase===0){copy=decode(JSON.stringify(w));replays++}
      tick(w)
      if(copy)tick(copy)
    }
    if(copy)assert.deepEqual(copy,w)
    const winner=w.heroes[w.crowns[left.faction]-1]
    assert.ok(winner.id===1||winner.id===2)
    wins[winner.id===1?a:b]++;elements[winner.affinity]++;races[winner.race]++
    if(winner===incumbent)defenses++
    games++
  }
}
console.log({games,wins,elements,races,defenses,timeout,replays})
assert.equal(games,1536)
assert.equal(timeout,0)
// Detect a runaway build or side without demanding exact parity from a finite sample.
assert.ok(replays>300)
for(const v of wins)assert.ok(v>=games*.24&&v<=games*.42)
for(const v of elements)assert.ok(v>=games*.17&&v<=games*.33)
for(const v of [...races,defenses])assert.ok(v>=games*.44&&v<=games*.56)
