import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,switchHero,tick,command,player} from '../src/engine.ts'
import {stagePack,decode} from '../src/storage.ts'
import {tactic} from '../src/skills.ts'
import way from '../content/packs/wayfarer.json' with {type:'json'}

const echo='wob.base:echo',wave='wob.base:wave',tide='wob.wayfarer:tide'
const reload=w=>decode(JSON.stringify(w))
function retire(w,level,leave='auto'){
  const h=player(w)
  Object.assign(h,{level,points:level-1,mastery:20})
  assert.ok(switchHero(w,{name:'Rain',race:1,affinity:2},leave))
  return h
}
test('Wayfarer teaches a retired hero Quickening and Crosswind through earned ranks and reloads',()=>{
  const w=stagePack(createWorld(7,'Ash',0,2),way),h=retire(w,9)
  // One advancement at most per turn, through the normal point ledger.
  const learned=[]
  for(let i=0;i<12;i++){
    const before=h.points;tick(w)
    const keys=Object.keys(h.build.ranks)
    assert.ok(keys.length-learned.length<=1)
    if(keys.length>learned.length)learned.push(keys.at(-1))
    assert.ok(before>=h.points)
    assert.deepEqual(reload(w),w)
  }
  assert.ok(learned.indexOf(wave)<learned.indexOf(echo)&&learned.indexOf(echo)<learned.indexOf(tide))
  assert.equal(h.build.ranks[tide],1)
  assert.ok(h.build.slots.includes(tide))
  assert.equal(h.points,0)
  const resumed=reload(w)
  for(let i=0;i<1500;i++){tick(w);tick(resumed)}
  assert.deepEqual(resumed,w)
  assert.ok(h.build.ready[tide]>0,'Crosswind must be cast, not just equipped')
  while(w.duels.some(d=>d.fighters.some(f=>f.id===h.id)))tick(w)
  const snapshot=structuredClone(h)
  assert.ok(switchHero(w,{id:h.id},'auto'))
  assert.deepEqual(player(w),{...snapshot,mode:'active'})
})
test('a forward reference through a shared multi-rank dependency reserves points and survives reload',()=>{
  const pack=structuredClone(way),n=pack.tree.nodes[0]
  const mid='wob.wayfarer:link'
  pack.tree.nodes=[
    {...n,requires:{[mid]:2,[echo]:2}},
    {...n,id:mid,name:'Link',costs:[1,1],requires:{[echo]:2}}
  ]
  const w=stagePack(createWorld(11,'Ash',0,0),pack)
  const h=retire(w,12)
  for(let i=0;i<20;i++)tick(w)
  assert.equal(h.build.ranks[echo],2)
  assert.equal(h.build.ranks[mid],2)
  assert.equal(h.build.ranks[tide],undefined)
  assert.equal(h.points,1,'one point held for the two-point unlock')
  const next=reload(w),former=next.heroes[0]
  former.level++;former.points++
  tick(next)
  assert.equal(former.build.ranks[tide],1)
  assert.equal(former.points,0)
  assert.deepEqual(reload(next),next)
})
test('an incompatible ancestor or level gate does not consume points or block later pack choices',()=>{
  const pack=structuredClone(way),n=pack.tree.nodes[0]
  pack.tree.nodes=[
    {...n,id:'wob.wayfarer:blocked',level:7,requires:{'wob.base:hide':1,'wob.base:veil':1}},
    {...n,id:'wob.wayfarer:future',level:45,requires:{'wob.base:block':1}},
    {...n,requires:{[wave]:1}}
  ]
  const w=stagePack(createWorld(31,'Ash',0,0),pack),h=retire(w,10)
  for(let i=0;i<12;i++)tick(w)
  assert.equal(h.path,'fury')
  assert.equal(h.build.ranks['wob.base:block'],undefined)
  assert.equal(h.build.ranks['wob.base:hide'],undefined)
  assert.ok(h.build.ranks[tide])
  assert.deepEqual(reload(w),w)
})
test('a dormant hero stays unchanged after pack installation and a third-slot skill gets a turn',()=>{
  const w=stagePack(createWorld(71,'Ash',0,1),way),h=retire(w,12,'dormant')
  const before=structuredClone(h)
  for(let i=0;i<300;i++)tick(w)
  assert.deepEqual(h,before)
  assert.ok(switchHero(w,{id:1},'auto'))
  for(const id of ['wob.base:lance',wave,echo,tide])assert.ok(command(w,h,'learn:'+id))
  for(const [i,id] of ['wob.base:lance',wave,tide].entries())assert.ok(command(w,h,'slot:'+i+':'+id))
  assert.ok(switchHero(w,{id:4},'auto'))
  h.build.ready['wob.base:lance']=w.tick-1
  h.build.ready[wave]=w.tick-2
  assert.equal(tactic(w,h,2),2)
  assert.equal(tactic(w,h,5),0)
  h.build.ready[tide]=w.tick+1
  assert.equal(tactic(w,h,2),1)
})

test('a late second pack can require a higher rank from a pinned dependency',()=>{
  const pack=structuredClone(way)
  pack.id='wob.sky';pack.name='Sky'
  pack.requires[way.id]=1
  const id='wob.sky:gust'
  pack.tree.nodes=[{...pack.tree.nodes[0],id,name:'Gust',requires:{[tide]:2}}]
  let w=stagePack(createWorld(81,'Ash',0,1),way)
  const h=retire(w,9)
  for(let i=0;i<10;i++)tick(w)
  assert.equal(h.build.ranks[tide],1)
  w=stagePack(w,pack)
  const past=w.heroes[0]
  past.level+=3;past.points+=3
  tick(w)
  assert.equal(past.build.ranks[tide],2)
  assert.equal(past.build.ranks[id],undefined)
  assert.equal(past.points,2)
  tick(w)
  assert.equal(past.build.ranks[id],1)
  assert.equal(past.points,0)
  assert.ok(past.build.slots.includes(id))
  assert.deepEqual(reload(w),w)
})
