import {legacy as asOld,historical} from './forge/compare.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,install,player,tick,trial,switchHero,command,region,maxHP} from '../src/engine.ts'
import {decode,stagePack} from '../src/storage.ts'
import {definitions,factionsIn,elementsIn,creature} from '../src/extensions.ts'
import {bundled,VALE,open,flood,nextStep} from '../src/regions.ts'
import {aims} from '../src/history.ts'
import moon from '../content/packs/moonrise.json' with {type:'json'}
const fresh=()=>createWorld(2026,'Sora',0,0)
const restore=w=>decode(JSON.stringify(w))
const enrol=(w,h)=>command(w,h,'pledge-wob.moonrise:watch')
const steps=(w,n)=>{for(let i=0;i<n;i++)tick(w)}
test('shared kills record reciprocal allies and a duel records a rivalry and former crown',()=>{
  const w=fresh(),[a,b]=w.heroes,r=region(w),target=r.beasts[0]
  Object.assign(b,{x:5,y:10})
  Object.assign(target,{x:6,y:10,hp:25,move:90})
  tick(w,{burst:true},new Map([[b.id,{burst:true}]]))
  assert.equal(target.hp,0)
  assert.equal(a.life.ties[0].hunts,1)
  assert.equal(b.life.ties[0].id,a.id)
  assert.equal(b.kills,1);assert.equal(a.kills,0)
  for(const h of [a,b])Object.assign(h,{level:3,points:2})
  trial(w,b);trial(w,a)
  while(w.duels.length)tick(w,{attack:true},new Map([[b.id,{}]]))
  assert.equal(a.life.ties[0].wins,1);assert.equal(b.life.ties[0].losses,1)
  assert.equal(b.life.titles[0].end,w.tick);assert.equal(b.life.goal,aims[4])
  assert.equal(a.life.battles[0].outcome,'won')
  assert.ok(switchHero(w,{name:'Zed',race:1,affinity:2},'dormant'))
  const past=structuredClone(a)
  steps(w,300)
  assert.deepEqual(restore(w).heroes[0],past)
  for(const edit of [l=>l.ties[0].id=1,l=>l.battles[0].opponent=999,l=>l.titles[0].end=1e9,l=>l.goal='x']){
    const v=structuredClone(w)
    edit(v.heroes[0].life)
    assert.throws(()=>restore(v))
  }
})
test('existing v2 saves migrate with unknown historical dates, without fabricated opponents',()=>{
  const w=fresh(),h=player(w)
  Object.assign(h,{level:3,points:2});trial(w,h)
  w.heroes=asOld(w).heroes;w.v=2;delete w.civ
  delete w.addons
  for(const a of w.heroes){delete a.life;delete a.skill}
  const v=restore(w)
  assert.equal(player(v).life.titles[0].start,null)
  assert.equal(player(v).life.battles.length,0)
  assert.equal(player(v).life.ties.length,0)
  assert.deepEqual(restore(v),v)
})
test('distant clocks serve travellers, preserve timed effects and stop idle wandering',()=>{
  const w=fresh(),r=install(w,bundled)
  const positions=r.beasts.map(({x,y})=>[x,y])
  const b=r.beasts[0]
  b.hp=1;b.burned=15;b.source=1
  steps(w,40)
  assert.equal(r.clock,10);assert.equal(b.hp,0);assert.equal(player(w).kills,1)
  assert.deepEqual(r.beasts.map(({x,y})=>[x,y]),positions)
  const h=w.heroes[1]
  h.regionId=r.id;Object.assign(h,bundled.link.entry)
  h.exploration.recent.push(r.id)
  steps(w,60)
  assert.equal(r.clock,30);assert.equal(w.regions[0].clock,100)
  for(let i=0;i<20;i++)tick(w,{},new Map([[h.id,{}]]))
  assert.equal(r.clock,50)
  assert.deepEqual(w,restore(w))
})
test('fast path preserves breadth-first tie breaking and avoids impassable terrain',()=>{
  const w=fresh();install(w,bundled)
  for(const r of w.regions)for(let i=0;i<500;i++){
    const a={x:i%r.width,y:(i*13)%r.height},b={x:(i*7+1)%r.width,y:(i*3+5)%r.height}
    if(!open(r,a)||!open(r,b)||a.x===b.x&&a.y===b.y)continue
    assert.deepEqual(nextStep(r,a,b),flood(r,a,b).step)
  }
})
test('API 2 adds all five content categories without consuming a map slot or mutating the input',()=>{
  const original=fresh(),copy=structuredClone(original),w=stagePack(original,moon),h=player(w)
  assert.deepEqual(original,copy)
  assert.equal(w.regions.length,1);assert.equal(w.regions[0].id,VALE)
  const catalogue=definitions(w)
  for(const key of ['skills','elements','factions','bosses','companions'])for(const item of moon[key])assert.ok(catalogue.definitions.has(item.id))
  assert.equal(factionsIn(w).length,3);assert.equal(elementsIn(w).length,5)
  assert.equal(enrol(w,h),true)
  assert.ok(command(w,h,'attune-wob.moonrise:lunar'))
  assert.ok(!command(w,h,'equip-wob.moonrise:tidal-bloom'))
  assert.ok(command(w,h,'equip-wob.moonrise:gleam'))
  h.hp=80
  const b=region(w).beasts[0]
  Object.assign(b,{x:6,y:10,hp:20,move:30})
  tick(w,{attack:true})
  assert.equal(b.hp,6);assert.equal(h.hp,83)
  Object.assign(h,{level:3,points:2});trial(w,h)
  assert.equal(w.crowns[2],h.id)
  assert.equal(command(w,h,'pledge-wob.base:human'),false)
  const next=stagePack(w,bundled)
  assert.deepEqual(next.regions[1].influence,[0,0,0])
  assert.deepEqual(restore(next),next)
  assert.equal(original.crowns.length,2)
})
test('a pack boss enters its rage phase, rewards a kill, and reappears at its lair',()=>{
  const w=stagePack(fresh(),moon),r=region(w),h=player(w),b=r.beasts.at(-1)
  const boss=creature(w,r,b)
  Object.assign(h,{x:b.x-1,y:b.y})
  b.hp=1
  for(const m of r.beasts.slice(0,-1))m.strike=100
  tick(w)
  assert.equal(maxHP(h)-h.hp,boss.damage+boss.rage)
  tick(w,{burst:true})
  assert.equal(h.ore,2);assert.equal(h.renown,2)
  assert.match(h.memories[0],/Eclipse Howler/)
  Object.assign(h,{x:5,y:10})
  const v=restore(w)
  steps(v,600)
  const reborn=region(v).beasts.at(-1)
  assert.equal(reborn.hp,boss.hp);assert.equal(reborn.x,boss.x)
})
test('updates preserve IDs and dependencies, and malformed add-ons leave no partial changes',()=>{
  const w=stagePack(fresh(),moon),copy=structuredClone(w)
  const revised=structuredClone(moon);revised.version++;revised.skills[0].power++
  assert.equal(stagePack(w,revised).addons[0].skills[0].power,3)
  for(const alter of [
    p=>p.skills.reverse(),p=>p.factions[0].title='<h1>',p=>p.skills[0].power=100,
    p=>p.companions[0].frames[0][0]='.........8',p=>p.bosses[0].x=0,p=>p.bosses[0].x++,
    p=>p.bosses[0].region='missing:map',p=>p.elements[0].color='url(foo)',p=>p.skills[0].id=p.factions[0].id,
    p=>p.elements[0].reaction='script',p=>p.requires['not.here']=1,p=>p.run='code'
  ]){
    const v=structuredClone(revised);alter(v)
    assert.throws(()=>stagePack(w,v));assert.deepEqual(w,copy)
  }
  const other=structuredClone(w)
  other.addons=[]
  assert.throws(()=>restore(other))
})
