import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,player,command,region,maxHP,trial,tick,switchHero,install} from '../src/engine.ts'
import {bundled,VALE} from '../src/regions.ts'
import {duelFor} from '../src/arena.ts'
import {validGrid,selectPet} from '../src/pets.ts'
import {decode,stagePack} from '../src/storage.ts'
const fresh=()=>createWorld(70,'Sora',0,0)
const restore=w=>decode(JSON.stringify(w))
function arena(){
  const w=fresh(),[a,b]=w.heroes
  for(const h of [a,b])Object.assign(h,{level:3,points:2})
  assert.ok(trial(w,b));assert.ok(trial(w,a))
  return w
}
test('ruler duel runs on its own grid, blocks switching and survives reload with shots in flight',()=>{
  const w=arena(),[a,b]=w.heroes
  assert.equal(w.crowns[0],b.id)
  assert.ok(duelFor(w,a))
  assert.equal(command(w,a,'guard'),false)
  assert.equal(switchHero(w,{name:'Mira',race:1,affinity:3},'dormant'),false)
  tick(w,{attack:true,dy:1})
  assert.ok(w.duels[0].shots.length)
  assert.equal(w.duels[0].fighters[0].y,5)
  assert.equal(a.y,10)
  const v=restore(w)
  for(let i=0;i<240&&w.duels.length;i++){
    const cmd={attack:true,burst:true,dx:i<11?1:0}
    tick(w,cmd);tick(v,cmd)
  }
  assert.deepEqual(w,v)
  assert.equal(w.duels.length,0)
  assert.ok([a.id,b.id].includes(w.crowns[0]))
  assert.match(a.memories[0],/defeated/)
  assert.ok(a.trial>w.tick&&b.trial>w.tick)
})
test('an idle opponent can be beaten and a former hero can defend without changing world health',()=>{
  const w=arena(),[a,b]=w.heroes
  for(let i=0;i<240&&w.duels.length;i++)tick(w,{attack:true},new Map([[b.id,{}]]))
  assert.equal(w.crowns[0],a.id)
  assert.equal(a.hp,100)
  assert.ok(switchHero(w,{name:'Mira',race:0,affinity:1},'auto'))
  Object.assign(player(w),{level:3,points:2})
  assert.ok(trial(w,player(w)))
  for(let i=0;i<240&&w.duels.length;i++)tick(w)
  assert.equal(w.crowns[0],a.id)
  assert.equal(a.wins,1)
})
test('invalid duel participants, position, HP or projectile state are rejected',()=>{
  for(const alter of [d=>d.fighters[1].id=1,d=>d.fighters[0].hp=900,d=>d.fighters[0].x=15,d=>d.shots.push({side:1,path:[]})]){
    const w=arena()
    alter(w.duels[0])
    assert.throws(()=>restore(w))
  }
})
test('real regional kills drive hunting, trade, forge, mastery, control and truce',()=>{
  const w=fresh(),r=region(w),h=player(w)
  assert.ok(command(w,h,'contract'))
  assert.equal(command(w,h,'forge'),false)
  function slay(){
    const b=r.beasts[0]
    Object.assign(b,{hp:1,spawn:0,x:6,y:10})
    h.burst=0;tick(w,{burst:true})
  }
  for(let i=0;i<3;i++)slay()
  assert.equal(h.renown,1);assert.equal(h.contract,null)
  assert.ok(command(w,h,'contract'))
  for(let i=0;i<3;i++)slay()
  assert.equal(h.ore,3)
  assert.equal(h.renown,2);assert.equal(r.controller,0)
  assert.ok(command(w,h,'forge'));assert.equal(h.reinforcement,1)
  assert.ok(command(w,h,'buy'))
  assert.equal(command(w,h,'drink'),false)
  h.hp-=30
  assert.ok(command(w,h,'drink'));assert.equal(h.hp,maxHP(h))
  for(let i=0;i<6;i++)slay()
  assert.ok(command(w,h,'sell'))
  assert.ok(command(w,h,'ward'));assert.equal(command(w,h,'fury'),false)
  assert.ok(command(w,h,'trial'));assert.ok(command(w,h,'pact'))
  const prior=r.influence.slice();slay()
  assert.deepEqual(r.influence,prior)
  assert.deepEqual(w,restore(w))
})
test('an expansion hunt counts kills only where it was accepted',()=>{
  const w=fresh(),h=player(w);install(w,bundled)
  command(w,h,'contract')
  for(let i=0;i<30;i++)tick(w,{travel:bundled.region.id})
  Object.assign(region(w).beasts[0],{hp:1,spawn:0,x:h.x,y:h.y})
  tick(w,{burst:true})
  assert.ok(h.kills);assert.equal(h.contract.place,VALE);assert.equal(h.contract.progress,0)
})
test('updating a pack checks geometry, dependencies and version without mutating the source',()=>{
  const w=stagePack(fresh(),bundled),old=structuredClone(w)
  const p=structuredClone(bundled)
  assert.throws(()=>stagePack(w,p))
  p.version++;p.region.biome='frost'
  assert.equal(stagePack(w,p).regions[1].pack.version,2)
  p.link.exit.x++
  assert.throws(()=>stagePack(w,p))
  assert.deepEqual(w,old)
})
test('companion grid is bounded and cosmetic selection cannot affect the world',()=>{
  assert.ok(validGrid(1536,1872,8,9))
  assert.ok(!validGrid(1536,1872,8,18))
  assert.ok(!validGrid(1025,1024,8,8))
  const a=fresh(),b=fresh()
  selectPet('Moon moth')
  for(let i=0;i<300;i++)tick(a,{attack:true})
  selectPet('none')
  for(let i=0;i<300;i++)tick(b,{attack:true})
  assert.deepEqual(a,b)
})
test('content list detects a missing unoccupied region and imports the initial F01 format',()=>{
  const w=stagePack(fresh(),bundled)
  const f01=structuredClone(w)
  delete f01.content;delete f01.duels
  assert.deepEqual(restore(f01),w)
  w.regions.pop()
  assert.throws(()=>restore(w),/Missing or incompatible region/)
})
test('water followed by earth turns a brief root into a longer mud trap',()=>{
  const w=fresh(),a=player(w),b=region(w).beasts[0]
  Object.assign(b,{x:6,y:10,kind:2,hp:46})
  a.affinity=1;tick(w,{burst:true})
  a.affinity=2;a.burst=0
  const effects=tick(w,{burst:true})
  assert.ok(effects.some(e=>e.label==='Mud'))
  assert.equal(b.rooted,region(w).clock+30)
})
