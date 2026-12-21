import {open,dist,camp,nextStep} from '../src/regions.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,day,player,tick,upgrade,switchHero,trial,maxHP,MAX} from '../src/engine.ts'
import {save,load,decode,slots} from '../src/storage.ts'

const fresh=(element=0,seed=2026)=>createWorld(seed,'Rowan',0,element)
function steps(w,n,action={}){for(let i=0;i<n;i++)tick(w,action)}
const second={name:'Mira',race:1,affinity:2}
function range(element){
  const w=fresh(element)
  for(const b of w.regions[0].beasts)b.spawn=1000
  for(const h of w.heroes.slice(1))h.mode='dormant'
  const b=w.regions[0].beasts[0]
  Object.assign(b,{x:8,y:10,kind:2,hp:46,spawn:0,move:100})
  return {w,b,h:player(w)}
}
test('deterministic across render schedules and mid-flight saves',()=>{
  const a=fresh(),b=fresh()
  tick(a,{attack:true});tick(b,{attack:true})
  assert.ok(a.regions[0].bolts.length)
  const resumed=decode(JSON.stringify(b))
  for(let i=0;i<500;i++){
    const input={attack:true,dx:i<30?1:0,burst:i%100===0}
    tick(a,input);tick(resumed,input)
    if(i%4===0)JSON.stringify(resumed)
  }
  assert.deepEqual(a,resumed)
  assert.notDeepEqual(a.regions[0].terrain,fresh(0,100).regions[0].terrain)
})
test('movement rejects teleports and walls, paths cross the river',()=>{
  const w=fresh(),h=player(w)
  tick(w,{dx:3});assert.equal(h.x,5)
  tick(w,{dx:1,dy:1});assert.equal(h.x,5)
  h.x=1;h.y=10;tick(w,{dx:-1});assert.equal(h.x,1)
  assert.equal(nextStep(w.regions[0],h,{x:0,y:0}),undefined)
  for(let seed=1;seed<=25;seed++){
    const v=fresh(0,seed)
    for(const b of v.regions[0].beasts)assert.ok(open(v.regions[0],b)&&nextStep(v.regions[0],camp(v.regions[0],0),b))
    assert.ok(nextStep(v.regions[0],camp(v.regions[0],1),camp(v.regions[0],0)))
  }
})
test('fire ignites grass and water creates steam',()=>{
  const {w,b,h}=range(0)
  w.regions[0].terrain[10]=w.regions[0].terrain[10].slice(0,8)+','+w.regions[0].terrain[10].slice(9)
  steps(w,3,{attack:true})
  assert.ok(b.burned>0);assert.equal(w.regions[0].patches.length,1)
  h.affinity=1
  assert.ok(tick(w,{burst:true}).some(e=>e.kind==='mist'))
  assert.equal(w.regions[0].patches.length,0);assert.equal(b.burned,0);assert.ok(b.chilled>0)
})
test('stone roots, wind pushes, terrain blocks shots',()=>{
  const earth=range(2),air=range(3)
  steps(earth.w,3,{attack:true});steps(air.w,3,{attack:true})
  assert.ok(earth.b.rooted>0);assert.equal(air.b.x,9)
  const {w,b}=range(1)
  w.regions[0].terrain[10]=w.regions[0].terrain[10].slice(0,7)+'O'+w.regions[0].terrain[10].slice(8)
  steps(w,8,{attack:true,burst:true})
  assert.equal(b.hp,46)
})
test('an ability on cooldown cannot deal repeated damage',()=>{
  const {w,h,b}=range(2)
  tick(w,{burst:true})
  const hp=b.hp
  steps(w,12,{burst:true})
  assert.equal(b.hp,hp);assert.ok(h.burst>w.tick)
})
test('experience needs a real kill and points cannot be spent twice',()=>{
  const {w,h,b}=range(2)
  steps(w,20);assert.equal(h.xp,0)
  h.xp=40
  steps(w,30,{attack:true})
  assert.equal(h.kills,1);assert.equal(b.hp,0);assert.equal(h.level,2)
  assert.ok(upgrade(h,'guard'));assert.ok(!upgrade(h,'power'))
  assert.equal(h.hp,maxHP(h))
})
test('a fallen hero returns to camp with history and skills',()=>{
  const {w,h,b}=range(0)
  h.x=7;h.hp=1;h.kills=6;b.strike=0
  tick(w)
  assert.equal(h.falls,1);assert.equal(h.kills,6)
  assert.equal(dist(h,camp(w.regions[0],0)),0);assert.equal(h.hp,maxHP(h))
})
test('handoff preserves identity, former player earns a crown unaided',()=>{
  const w=fresh(),first=player(w)
  assert.ok(switchHero(w,second,'auto'))
  assert.equal(player(w).name,'Mira')
  steps(w,2400)
  assert.ok(first.kills>0&&first.level>=3&&first.wins>0)
  assert.equal(player(w).xp,0)
  const snapshot=structuredClone(first)
  assert.ok(switchHero(w,{id:1},'auto'))
  assert.deepEqual(player(w),{...snapshot,mode:'active'})
  assert.equal(day(w),5)
})
test('dormancy vacates a crown and revokes projectiles, then restores safely',()=>{
  const w=fresh(),h=player(w)
  assert.equal(trial(w,h),'')
  h.level=3;h.points=2
  assert.ok(trial(w,h));assert.equal(w.crowns[0],h.id)
  tick(w,{attack:true});assert.equal(w.regions[0].bolts.length,1)
  switchHero(w,second,'dormant')
  const copy=structuredClone(h)
  assert.equal(w.crowns[0],0);assert.equal(w.regions[0].bolts.length,0)
  steps(w,600)
  assert.deepEqual(copy,h);assert.equal(trial(w,h),'')
  assert.ok(switchHero(w,{id:1},'auto'));assert.equal(player(w).points,2)
})
test('failed switches preserve the world and NPCs cannot be claimed',()=>{
  const w=fresh(),copy=structuredClone(w)
  for(const arg of [{id:2},{id:1},{...second,name:'Rowan'},{...second,name:'<bad>'},{...second,race:4}]){
    assert.equal(switchHero(w,arg,'auto'),false)
  }
  assert.deepEqual(w,copy)
  for(let i=1;i<MAX;i++)assert.ok(switchHero(w,{...second,name:'Mira'+i},'auto'))
  assert.equal(switchHero(w,second,'auto'),false)
  assert.equal(w.heroes.filter(h=>h.mode==='active').length,1)
})
test('a single title holder, bounded challenges and separate factions',()=>{
  const w=fresh(),[a,b,c]=w.heroes
  for(const h of w.heroes){h.level=3;h.points=2}
  assert.ok(trial(w,a));assert.ok(trial(w,c));assert.ok(trial(w,b))
  assert.ok([a.id,b.id].includes(w.crowns[0]));assert.equal(w.crowns[1],c.id)
  assert.equal(trial(w,b),'')
})
test('two-slot save recovers after corruption and interrupted write',()=>{
  const db=new Map(),store={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
  const w=fresh()
  save(store,w);steps(w,12);save(store,w)
  assert.deepEqual(load(store).w,w)
  db.set(slots[1],'{');assert.equal(load(store).w.tick,0)
  store.setItem=()=>{throw Error('Disk full')}
  assert.throws(()=>save(store,w))
  assert.equal(load(store).w.tick,0)
})
test('incompatible or malformed imports are rejected',()=>{
  for(const patch of [{v:4},{v:2},{pack:'absent'},{heroes:[]},{regions:[]},{crowns:[3,1]}]){
    assert.throws(()=>decode(JSON.stringify({...fresh(),...patch})))
  }
  for(const patch of [{bolts:[{}]},{patches:[{owner:16}]},{terrain:[]}]){
    const w=fresh()
    Object.assign(w.regions[0],patch)
    assert.throws(()=>decode(JSON.stringify(w)))
  }
})
