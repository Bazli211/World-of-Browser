import {observed} from './observe.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
const {start}=await import('../runes/world.mjs')
const {tick,switchHero,maxHP}=await import('../../src/engine.ts')
const {ground,camp,dist}=await import('../../src/regions.ts')
const {assign}=await import('../../src/expeditions.ts')
const {newLife}=await import('../../src/history.ts')
const {closeCrossings}=await import('../../src/generated.ts')

for(const race of [0,1])for(const persona of ['Hunter','Explorer','Warden']){
  test('Existing duties precede camp for '+persona+' '+race,()=>{
    const w=start(race),r=w.regions[1],h=w.heroes[0],home=camp(r,race)
    assert(switchHero(w,{name:'Sky',race:1-race,affinity:0},'auto'))
    Object.assign(h,{regionId:r.id,x:home.x+3,y:home.y,persona,life:newLife(persona),ore:6,nextTrip:300})
    const to={x:h.x+3,y:h.y}
    assign(w,h,to)
    const prior=h.x
    if(persona==='Warden')w.crowns[h.faction]=race?3:2
    if(persona==='Warden')w.civ.crises.push({id:h.id,king:w.crowns[h.faction],f:h.faction,phase:'mobilize',start:0,due:300})
    if(persona==='Hunter')Object.assign(r.beasts[0],{x:to.x,y:to.y,spawn:0})
    tick(w);tick(w)
    const rows=observed(tick,w,{},new Map(),1).rows
    assert(!rows.some(e=>e.kind==='shop'))
    if(persona==='Hunter')assert.equal(h.trip.hunt.slot,0)
    if(persona==='Explorer')assert(h.x>prior&&h.trip.phase==='out')
    if(persona==='Warden')assert(!h.trip||h.trip.reason==='crown duty')
    assert.equal(h.ore,6)
  })
  test('Retreat and due departures precede shopping '+persona+' '+race,()=>{
    const w=start(race),h=w.heroes[0],r=w.regions[0]
    assert(switchHero(w,{name:'Sky',race:1-race,affinity:0},'auto'))
    Object.assign(h,{persona,life:newLife(persona),ore:3,x:race?26:8,potions:0,hp:Math.floor(maxHP(h)*.21)})
    const rows=observed(tick,w,{},new Map(),1).rows
    assert(!rows.some(e=>e.kind==='shop'))
    assert(rows.find(e=>e.kind==='intent').action.goal)
    h.hp=maxHP(h);h.nextTrip=2
    assert(!observed(tick,w,{},new Map(),1).rows.some(e=>e.kind==='shop'))
    assert(h.journey||h.regionId!==r.id)
  })
}
test('A restricted camp and the rotated-out ninth actor cannot request another route',()=>{
  const w=start(),h=w.heroes[0],r=w.regions[1],index=ground(r),home=camp(r,0)
  for(const name of ['Ada','Pax','Sky','Eve','Jade','Fen'])assert(switchHero(w,{name,race:1,affinity:0},'auto'))
  assert.equal(w.heroes.length,10)
  for(const a of w.heroes.slice(1,-1))a.mode='dormant'
  Object.assign(h,{regionId:r.id,x:home.x+3,y:home.y,ore:3,nextTrip:600})
  for(const b of r.beasts)b.spawn=600
  const router=index.router,old=router.step
  let calls=0
  router.step=(...a)=>{calls++;return old(...a)}
  closeCrossings(w,r,index.crossings.slice(0,2).map(c=>c.id))
  router.restrict([{x:h.x-1,y:h.y},{x:h.x+1,y:h.y},{x:h.x,y:h.y+1},{x:h.x,y:h.y-1}])
  const warm=()=>observed(tick,w,{},new Map(),1).rows
  for(let i=0;i<3;i++)assert(!warm().some(e=>e.kind==='shop'))
  assert(dist(h,home)>1&&h.ore===3&&calls<=1)
  closeCrossings(w,r,[])
  w.tick=23
  const prior=calls
  assert(!warm().some(e=>e.kind==='shop'))
  assert.equal(calls,prior)
  for(let i=0;i<30&&!h.reinforcement;i++)warm()
  assert.equal(h.reinforcement,1)
})
test('Reclaiming mid-step or binding the other seat cancels future intent',()=>{
  for(const reclaim of [true,false]){
    const w=start(),h=w.heroes[0]
    assert(switchHero(w,{name:'Sky',race:1,affinity:0},'auto'))
    Object.assign(h,{x:8,ore:3})
    tick(w)
    assert.equal(h.x,7)
    if(reclaim)assert(switchHero(w,{id:1},'auto'))
    for(let i=0;i<6;i++)tick(w,{},reclaim?new Map():new Map([[1,{}]]))
    assert.deepEqual([h.x,h.ore,h.reinforcement],[7,3,0])
  }
})
