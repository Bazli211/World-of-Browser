import test from 'node:test'
import assert from 'node:assert/strict'
import {fieldStep,quiet} from '../../src/runefield.ts'
import {engine,fixture} from '../refund/stage.mjs'
const m=await engine()
const base=[m.start(),m.start(1)]
// Use the real spell chooser and simultaneous resolver. Inject only the plan,
// line visibility and a later actor's decision between proposal and launch.
function exercise({race=0,persona='Explorer',diagonal=0,offset=0,mode='auto',bound=false,plan=quiet,
  visible=true,change,duel=false,spawn=0,second=false,channel=0,shared=0}={}){
  const {heroes,regions}=base[race]
  const h=structuredClone(heroes[0]),r=structuredClone(regions[0])
  const w={heroes:[h],tick:100}
  Object.assign(h,{mode,x:21,y:10,cooldown:w.tick+offset,persona})
  Object.assign(h.soul,{channel,shared})
  for(const b of r.beasts)b.spawn=999
  const target=Object.assign(r.beasts[0],{x:22,y:10+diagonal,hp:45,spawn})
  Object.assign(r.beasts[1],{x:second?20:25,y:10,spawn:0})
  const players=[h]
  if(change)players.push({...structuredClone(h),id:2,mode:'active'})
  fieldStep(w,r,players,h,bound?new Map([[1,{}]]):new Map(),{},[],()=>duel,()=>plan,
    (w,r,h,a)=>a,(w,r,a)=>{if(a.id===2)change(h,target)},()=>assert.fail('unearned damage'),
    (r,h,b)=>visible?[{x:b.x,y:b.y}]:[])
  return {h,shots:r.bolts}
}
for(const race of [0,1])for(const persona of ['Hunter','Explorer','Warden']){
  test('Adjacent defense '+race+' '+persona,()=>{
    for(const diagonal of [0,1])for(const offset of [-1,0,1]){
      const {h,shots}=exercise({race,persona,diagonal,offset,second:true,shared:101})
      assert.deepEqual(shots.map(s=>s.target),offset>0?[]:[0])
      assert.equal(h.cooldown,offset>0?101:106)
      assert.equal(h.soul.seq,0)
    }
  })
}
test('Hold, movement, bound seats and unavailable shots are never idle permission',()=>{
  for(const config of [{bound:true},{mode:'active'},{mode:'dormant'},{plan:{}},{plan:{dx:1}},
    {plan:{travel:'vale'}},{duel:true},{visible:false},{spawn:120}]){
    assert.deepEqual(exercise(config).shots,[])
  }
  for(const change of [(h,b)=>b.spawn=120,(h,b)=>b.x+=2,h=>h.mode='active',h=>h.hp=0,h=>h.regionId='elsewhere']){
    const {h,shots}=exercise({change})
    assert.equal(shots.length,0)
    assert.equal(h.cooldown,100)
  }
})
test('A chosen spell takes precedence. No bonus shot on acceptance or release',async()=>{
  const {h,shots}=exercise({channel:100})
  assert(h.soul.pending)
  assert.equal(shots.length,0)
  const w=await fixture(m,'kindle',21)
  while(w.tick<27)m.tick(w)
  assert.equal(w.heroes[0].cooldown,0)
  assert.equal(w.heroes[0].soul.channel,61)
})
test('An incoming bolt can intercept first. Defensive intent grants no immunity',async()=>{
  const w=await fixture(m,'kindle',14,'adjacent'),r=w.regions[0],h=w.heroes[0],b=r.beasts[6]
  const hits=h.mastery
  r.bolts.push({owner:h.id,target:b.id,origin:{x:h.x,y:h.y},path:[{x:b.x,y:b.y}]})
  b.hp=1
  m.tick(w)
  assert.equal(h.mastery,hits+1)
  assert.equal(h.kills,1)
  assert(b.spawn)
  const other=await fixture(m,'kindle',14,'adjacent'),v=other.heroes[0]
  v.hp=1;v.potions=0;v.cooldown=30;other.regions[0].beasts[6].strike=0
  m.tick(other)
  assert.equal(v.falls,1)
})
