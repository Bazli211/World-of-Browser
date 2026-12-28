import {legacy as asOld,historical} from './forge/compare.mjs'
// Exercise actual previous writers, including v0.5.0's stale daily flags and the
// seed-10 civil arena already in progress at tick 16,200. No rewriting old history.
import assert from 'node:assert/strict'
import {reference as old,oldStorage,previous as prior,previousStorage} from './civ-reference.mjs'
import {decode} from '../src/storage.ts'
import {switchHero,tick} from '../src/engine.ts'
import {events,dayAt} from '../src/civ.ts'
import {bundled} from '../src/regions.ts'
import original from '../docs/v0.5.0/civilizations.json' with {type:'json'}
const json=JSON.stringify
const convert=w=>decode(json(previousStorage.decode(json(w))))
const run=(engine,w,t)=>{while(w.tick<t)engine.tick(w,{})}
const seed7=old.createWorld(7,'Sky',1,3)
run(old,seed7,50)
old.switchHero(seed7,{name:'Mira',race:1,affinity:3},'auto')
const a=previousStorage.decode(json(oldStorage.decode(json(seed7))))
while(a.tick<60000&&a.heroes[0].faction===1)prior.tick(a,{})
assert.equal(a.tick,25800)
assert.ok(a.civ.log.some(e=>e[1]==='defect'&&e[5]===1))
const b=convert(a),hero=structuredClone(a.heroes[0])
assert.ok(switchHero(b,{id:1},'auto'));assert.deepEqual(asOld(b).heroes[0],{...hero,mode:'active'})

const sleepy=prior.createWorld(2,'Rowan',0,0)
prior.switchHero(sleepy,{name:'Mira',race:1,affinity:1},'auto')
run(prior,sleepy,595)
prior.switchHero(sleepy,{id:1},'auto')
prior.switchHero(sleepy,{id:4},'dormant')
run(prior,sleepy,4199)
assert.equal(sleepy.civ.members[0].beaten,1)
const fixed=convert(sleepy)
assert.deepEqual(asOld(fixed).heroes,sleepy.heroes)
assert.deepEqual(fixed.civ.members[0],{...sleepy.civ.members[0],days:0,work:0,shared:0,beaten:0,since:595,bout:595,bid:true})
assert.deepEqual(decode(json(fixed)),fixed)

const vale=prior.createWorld(10,'Idle',0,2)
run(prior,vale,16200)
const active=convert(vale)
assert.equal(active.civ.crises[0].phase,'trial')
assert.deepEqual(active.duels,vale.duels)
run(prior,vale,16253)
while(active.tick<16253)tick(active,{})
assert.deepEqual(active.crowns,vale.crowns)
const result=active.civ.log.find(e=>e[1]==='revolt')
assert.deepEqual(result,vale.civ.log.find(e=>e[1]==='revolt'))
assert.equal(dayAt(result[0]),dayAt(16200))
assert.equal(active.heroes[result[4]-1].name,'Neri')
while(active.tick<60000)tick(active,{})
assert.ok(active.civ.archive.includes(result))
assert.deepEqual(decode(json(active)),active)

let restored=0
const sums=Object.fromEntries(events.map(k=>[k,0]))
for(const two of [false,true])for(let seed=17;seed<=24;seed++){
  const w=prior.createWorld(seed,'Idle',seed%2,seed%4)
  if(two)prior.install(w,bundled)
  run(prior,w,60000)
  const next=convert(w),copy=decode(json(next))
  const pre=structuredClone(next)
  for(const m of pre.civ.members){delete m.since;delete m.bout;delete m.bid}
  assert.deepEqual(asOld(pre),{...w,civ:{...w.civ,v:3,archive:[]}})
  for(let i=0;i<1200;i++){tick(next,{});tick(copy,{})}
  assert.deepEqual(next,copy)
  restored++
  events.forEach((k,i)=>sums[k]+=w.civ.counts[i])
}
assert.equal(sums.war,109);assert.equal(sums.capture,14);assert.equal(sums.rise,16)
const regular=r=>r.defend+r.succession-r.revolt-r.repel
console.log('Previous engine migrations and replays',restored,'original ordinary contests across 48 worlds',
  regular(sums)+original.rows.reduce((n,r)=>n+regular(r),0))
