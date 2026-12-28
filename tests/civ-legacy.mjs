import {legacy as asOld,historical} from './forge/compare.mjs'
import {reference as old,oldStorage} from './civ-reference.mjs'
import {decode,stagePack} from '../src/storage.ts'
import {tick,createWorld,switchHero,install,command} from '../src/engine.ts'
import {bundled} from '../src/regions.ts'
import moon from '../content/packs/moonrise.json' with {type:'json'}
import way from '../content/packs/wayfarer.json' with {type:'json'}
import {factionPack} from './faction-pack.mjs'
import assert from 'node:assert/strict'
const json=JSON.stringify
const metrics={legacy:0,pact:0,travel:0,crowned:0,duels:0,ruled:0,fought:0,joined:0,dormant:0,replayed:0,packRulers:0,refuge:0,synthetic:0}
for(let seed=1;seed<=16;seed++){
  const prior=old.createWorld(seed,'Sora',seed%2,seed%4)
  old.install(prior,bundled)
  old.switchHero(prior,{name:'Fin',race:1,affinity:3},'auto')
  old.switchHero(prior,{name:'Sky',race:0,affinity:1},'dormant')
  for(let i=0;i<1800+seed*31;i++){
    old.tick(prior)
    if(seed%3===0&&i>=1600)for(const h of prior.heroes.slice(0,3))if(old.command(prior,h,'pact'))break
  }
  const saved=oldStorage.decode(json(prior)),w=decode(json(saved)),{v,civ,...continuity}=asOld(w)
  assert.deepEqual({...continuity,v:2},saved)
  assert.ok(v===3&&civ.log.length===0&&civ.day===Math.floor(prior.tick/600))
  assert.throws(()=>oldStorage.decode(json(w)))
  metrics.legacy++;metrics.travel+=+prior.heroes.some(h=>h.journey)
  metrics.pact+=+(prior.pactUntil>prior.tick);metrics.crowned+=+prior.crowns.some(Boolean);metrics.duels+=+!!prior.duels.length
  const copy=decode(json(w))
  for(let i=0;i<1200;i++){tick(w);tick(copy)}
  assert.deepEqual(w,copy);metrics.replayed++
  const roster=structuredClone(w.heroes)
  let world=stagePack(stagePack(stagePack(w,moon),way),factionPack(0,1))
  world=stagePack(world,{...way,version:2})
  const next=structuredClone(moon)
  next.factions[0].name='Renamed Moonrise Council';next.version++
  world=stagePack(world,next)
  assert.deepEqual(world.heroes,roster)
  assert.deepEqual(world.crowns.slice(0,2),w.crowns)
  assert.deepEqual(world.content.slice(0,w.content.length),w.content)
  const seen=new Set()
  for(let j=0;j<30000;j++){
    tick(world,{})
    if(world.tick%600===0){
      for(const [,kind,f,g,a,b,,,] of world.civ.log){
        if(kind==='join'&&f>=2)seen.add('refuge')
        if(kind==='join'&&f===3)seen.add('synthetic')
        if((kind==='join'||kind==='defect')&&b===1)seen.add('joined')
      }
      if(world.crowns.slice(2).some(Boolean))seen.add('packRulers')
      const h=world.heroes[0]
      if(world.crowns.includes(1))seen.add('ruled')
      if(h.life.battles.some(b=>b.tick>prior.tick))seen.add('fought')
    }
    if(j%3000===0)world=decode(json(world))
  }
  for(const key of seen)metrics[key]++
  assert.deepEqual(asOld(world).heroes[3],prior.heroes[3]);metrics.dormant++
  for(let i=0;i<241&&!switchHero(world,{id:1},'auto');i++)tick(world)
  assert.equal(world.heroes[0].mode,'active')
  assert.deepEqual(decode(json(world)),world)
}
console.log(metrics)
// The long-established former rulers in the main cohort may never want to leave.
// A separate, genuinely early retirement also has to survive migration and reclaim.
for(const [k,n] of Object.entries(metrics))if(k!=='joined')assert.ok(n>0,k)
// Repeat the whole early-retirement cohort. Political changes can change which
// heroes leave. Seed 7's original v0.5.0 move and reclaim are covered in civ-upgrade.
const moves=[]
for(let seed=1;seed<=24;seed++){
  const early=old.createWorld(seed,'Sky',seed%2,seed%4)
  for(let i=0;i<50;i++)old.tick(early)
  old.switchHero(early,{name:'Mira',race:seed%2,affinity:seed%4},'auto')
  const a=decode(json(oldStorage.decode(json(early))))
  while(a.tick<60000&&a.heroes[0].faction===seed%2)tick(a,{})
  if(a.heroes[0].faction===seed%2)continue
  assert.ok(a.civ.log.some(e=>e[1]==='defect'&&e[5]===1))
  const b=decode(json(a)),prior=structuredClone(b.heroes[0])
  assert.ok(switchHero(b,{id:1},'auto'))
  assert.deepEqual(b.heroes[0],{...prior,mode:'active'})
  moves.push([seed,b.tick])
}
assert.ok(moves.length)
console.log('Reclaimed autonomous defectors from 24 early retirements',moves)
// Paired control fixture. Withdraw the idle lead from both competing factions by
// adding an observer faction. No kills, co-hunts or presence by the lead can help either side.
for(const observer of [false,true]){
  let w=createWorld(1,'Idle',1,1)
  if(observer){
    w=stagePack(w,factionPack(0,1))
    assert.ok(command(w,w.heroes[0],'pledge-test.polity0:house0'))
  }
  for(let i=0;i<24000;i++)tick(w,{})
  assert.ok(w.heroes[0].kills===0&&w.civ.sites[0].tier&&w.heroes.length===5)
  assert.ok(w.civ.pairs.some(p=>p.a===0&&p.b===1&&p.score<0))
  console.log('Observer faction',observer,'settled tier',w.civ.sites[0].tier,'thrones',w.crowns)
}
