import {legacy as asOld,historical} from './forge/compare.mjs'
// Generate saves with the pinned writers, without borrowing any candidate data.
import {release as old,releaseStorage, pin} from './civ-reference.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createWorld,player,tick,switchHero} from '../src/engine.ts'
import {decode} from '../src/storage.ts'
import {willing} from '../src/civ.ts'
const prev=await import(pathToFileURL(resolve(pin,'src/civ.ts')))
const {bundled}=await import(pathToFileURL(resolve(pin,'src/regions.ts')))
const load=name=>JSON.parse(readFileSync(resolve(pin,name)))
const json=JSON.stringify
function migrate(w){
  const raw=json(w)
  assert.deepEqual(releaseStorage.decode(raw),w)
  const n=decode(raw),copy=structuredClone(n)
  assert.deepEqual(decode(json(n)),n)
  for(const m of copy.civ.members){delete m.since;delete m.bid;delete m.bout}
  copy.civ.v=2
  assert.deepEqual(asOld(copy),w)
  assert.throws(()=>releaseStorage.decode(json(n)))
  return n
}
for(const [seed,at,id] of [[3,13952,2],[7,48003,3],[20,13803,3],[22,17002,2]]){
  const w=old.createWorld(seed,'Idle',seed%2,seed%4)
  const fresh=createWorld(seed,'Idle',seed%2,seed%4)
  let divergence=0
  while(w.tick<60000){
    old.tick(w,{});tick(fresh,{})
    if(!divergence&&w.duels.length!==fresh.duels.length)divergence=w.tick
    if(w.tick!==at)continue
    const n=migrate(w),h=w.heroes[id-1],r=w.crowns[h.faction]-1
    assert.ok(!prev.willing(w,h,w.heroes[r]))
    assert.ok(willing(n,n.heroes[id-1],n.heroes[r]))
    assert.equal(n.civ.members[id-1].since,w.civ.members[id-1].changed)
    assert.ok(fresh.duels.some(d=>d.fighters[0].id===id))
    const copy=decode(json(n))
    for(let i=0;i<1200;i++){tick(n);tick(copy)}
    assert.deepEqual(copy,n)
  }
  assert.equal(divergence,at)
  const row=load('docs/civilizations.json').rows.find(r=>r.name==='V'+seed)
  assert.deepEqual(w.civ.counts,prev.events.map(k=>row[k]))
  console.log('Pinned challenger restored',seed,divergence)
}
for(let rank=0;rank<=3;rank++){
  let w=old.createWorld(2026,'Rowan',0,0)
  old.install(w,bundled)
  for(const id of ['moonrise','wayfarer'])w=releaseStorage.stagePack(w,load('content/packs/'+id+'.json'))
  const [h,rival]=w.heroes
  Object.assign(h,{level:12,points:11,ore:9})
  for(let i=0;i<rank;i++)assert.ok(old.command(w,h,'forge'))
  for(const cmd of ['equip-wob.moonrise:gleam','learn:wob.base:wave','learn:wob.base:echo','learn:wob.wayfarer:tide','slot:0:wob.wayfarer:tide'])assert.ok(old.command(w,h,cmd),cmd)
  assert.equal(h.blade,rank)
  const n=migrate(w)
  for(const input of [{attack:true},{burst:true},{slot:0},...Array(8).fill({})]){
    old.tick(w,input);tick(n,input)
    assert.deepEqual(asOld(n).heroes,w.heroes);assert.deepEqual(n.regions,w.regions)
  }
  assert.ok(old.switchHero(w,{name:'Mira',race:1,affinity:1},'dormant'))
  const restored=migrate(w)
  assert.ok(switchHero(restored,{id:1},'auto'));assert.ok(old.switchHero(w,{id:1},'auto'))
  assert.equal(player(restored).reinforcement,rank)
  assert.deepEqual(asOld(restored).heroes,w.heroes)
  Object.assign(h,bundled.link.exit,{move:0})
  old.tick(w,{travel:bundled.region.id})
  assert.equal(h.regionId,bundled.region.id)
  migrate(w)
  Object.assign(rival,{level:12,points:11})
  assert.ok(old.trial(w,rival));assert.ok(old.trial(w,h))
  old.tick(w,{attack:true})
  const duel=migrate(w)
  for(let i=0;i<245;i++){
    old.tick(w,{attack:true,burst:true});tick(duel,{attack:true,burst:true})
    assert.deepEqual(w.duels,duel.duels)
  }
  assert.deepEqual(w.crowns,duel.crowns)
}
console.log('Pinned 0.5.1: blade 0–3, packs, control, both maps and mid-trial replay passed')
