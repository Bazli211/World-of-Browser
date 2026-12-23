import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,trial,switchHero,tick,command} from '../src/engine.ts'
import {willing,nextContest,record} from '../src/civ.ts'
import {data} from '../src/regions.ts'
import {decode} from '../src/storage.ts'
const reload=w=>decode(JSON.stringify(w))
const time=(w,t)=>{w.tick=t;w.civ.day=Math.floor(t/600)}
const pledge=(w,h,f)=>assert.ok(command(w,h,'pledge-'+data.factions[f].id))
function veteran(){
  const w=createWorld(7,'Rin',0,1),[h,,king]=w.heroes
  for(const a of [king,h])Object.assign(a,{level:3,points:2})
  trial(w,h);trial(w,king)
  assert.ok(w.civ.members[0].bid)
  switchHero(w,{name:'Ria',race:1,affinity:0},'dormant')
  time(w,600)
  switchHero(w,{id:1},'auto')
  pledge(w,h,1)
  assert.ok(switchHero(w,{id:4},'auto'))
  Object.assign(w.civ.members[0],{loyal:100,anger:0})
  return w
}
test('a veteran keeps waiting through unrelated contests, archive turnover and reload',()=>{
  const w=veteran(),[h,,king]=w.heroes
  for(let i=1;i<=10;i++){
    time(w,i*1200)
    king.life.battles.unshift({tick:w.tick,opponent:4,faction:1,outcome:'defended'})
    king.life.battles.splice(8)
    Object.assign(w.civ.members[2],{bid:true,bout:w.tick})
    king.trial=w.tick+300
    for(let j=0;j<10;j++)record(w,'hold',0,'defense',2,3,0,1)
  }
  assert.equal(w.civ.members[0].since,600)
  assert.equal(h.life.battles.length,0)
  assert.equal(nextContest(w,king),13200)
  time(w,13199)
  assert.ok(!willing(w,h,king))
  time(w,13200)
  const b=reload(w)
  for(const a of [w,b]){
    assert.ok(willing(a,a.heroes[0],a.heroes[2]))
    a.civ.members[0].days=1
    assert.ok(!willing(a,a.heroes[0],a.heroes[2]))
  }
})
test('rejoining discards a prior tenure, retains the spent first bid and leaves rest passive',()=>{
  const w=veteran(),[h,,king]=w.heroes
  const m=w.civ.members[0]
  time(w,1800)
  assert.ok(trial(w,h))
  while(w.duels.length)tick(w,{},new Map([[1,{}]]))
  assert.equal(m.bout,w.tick)
  if(w.crowns.includes(h.id)){
    switchHero(w,{id:1},'auto')
    switchHero(w,{id:4},'dormant')
    switchHero(w,{id:1},'auto')
    switchHero(w,{id:4},'auto')
    time(w,4000);trial(w,king)
  }
  time(w,4800);pledge(w,h,0)
  time(w,15000);pledge(w,h,1)
  assert.equal(m.bout,-1);assert.ok(m.bid)
  assert.equal(m.since,w.tick)
  assert.ok(!willing(w,h,king))
  assert.deepEqual(reload(w).civ.members[0],m)
})
test('unrelated display eviction cannot grant a first bid or erase protection',()=>{
  const w=createWorld(5,'Ash',0,0)
  for(const h of w.heroes.slice(0,2))Object.assign(h,{level:3,points:2})
  trial(w,w.heroes[1]);trial(w,w.heroes[0])
  while(w.duels.length)tick(w,{})
  const [a,b]=w.heroes,king=w.heroes[w.crowns[0]-1],h=a===king?b:a
  for(const x of [a,b])x.life.battles=[]
  const r=reload(w)
  assert.equal(nextContest(r,r.heroes[king.id-1]),w.tick+1200)
  assert.ok(r.civ.members[h.id-1].bid)
  assert.equal(r.civ.members[h.id-1].bout,w.tick)
  for(const values of [{bid:false},{since:-1},{bout:w.tick+1},{since:w.tick,bout:0}]){
    const bad=structuredClone(r);Object.assign(bad.civ.members[0],values)
    assert.throws(()=>reload(bad))
  }
})
test('an old clock with unknown dates starts once, late arrivals do not inherit world age',()=>{
  const w=createWorld(3,'Ash',0,0)
  time(w,12000)
  assert.ok(switchHero(w,{name:'Taz',race:1,affinity:0},'auto'))
  assert.equal(w.civ.members[3].since,12000)
  assert.equal(w.civ.members[3].changed,-3000)
  w.civ.v=2
  for(const m of w.civ.members){delete m.bid;delete m.bout;delete m.since}
  const r=reload(w)
  time(r,18000)
  assert.equal(reload(r).civ.members[3].since,12000)
  const fresh=createWorld(42,'Reed',0,0)
  while(fresh.heroes.length===3&&fresh.tick<6000)tick(fresh,{})
  assert.equal(fresh.civ.members[3].since,fresh.tick)
})
