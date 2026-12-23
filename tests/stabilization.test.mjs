import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dayAt} from '../src/civ.ts'
import {createWorld,player,tick,switchHero,day,command} from '../src/engine.ts'
import {data} from '../src/regions.ts'
import {decode} from '../src/storage.ts'
const reload=w=>decode(JSON.stringify(w))
const advance=(w,t)=>{while(w.tick<t)tick(w,{})}
test('a real defeat just before rest expires without erasing personal history or faction service',()=>{
  const w=createWorld(2,'Rowan',0,0)
  assert.ok(switchHero(w,{name:'Mira',race:1,affinity:1},'auto'))
  advance(w,595)
  const m=w.civ.members[0],prior=structuredClone(m),site=structuredClone(w.civ.sites[0])
  assert.equal(m.beaten,1);assert.equal(m.shared,1);assert.equal(m.work,2)
  assert.ok(switchHero(w,{id:1},'auto'))
  assert.ok(switchHero(w,{id:4},'dormant'))
  assert.deepEqual(m,{...prior,work:0,shared:0,beaten:0,days:0})
  assert.deepEqual(w.civ.sites[0],site)
  const frozen=structuredClone(w.heroes[0])
  advance(w,4199)
  const b=reload(w)
  assert.deepEqual(b.heroes[0],frozen)
  for(const a of [w,b]){
    assert.ok(switchHero(a,{id:1},'auto'))
    assert.ok(switchHero(a,{id:4},'auto'))
    tick(a,{})
    assert.equal(a.civ.members[0].loyal,63)
    assert.equal(a.civ.members[0].anger,37)
    assert.ok(a.heroes[0].life.battles.some(e=>e.tick===595&&e.outcome==='lost'))
  }
  assert.deepEqual(w,b)
})
test('occurrence days agree across the world, memories and chronicle, including exact boundaries',()=>{
  for(const [t,d] of [[0,1],[1,1],[599,1],[600,2],[601,2],[1199,2],[1200,3],[16200,28],[16253,28]]){
    const w=createWorld(10,'Idle',0,2)
    w.tick=t;w.civ.day=Math.floor(t/600)
    assert.ok(command(w,player(w),'pledge-'+data.factions[1].id))
    assert.equal(day(w),d);assert.equal(dayAt(reload(w).civ.log.at(-1)[0]),d)
    assert.ok(player(w).memories[0].endsWith('day '+d))
  }
})
import {legitimacy,nextContest,willing} from '../src/civ.ts'
import {trial} from '../src/engine.ts'
test('legitimacy, loyalty and recovery govern repeat NPC bids without locking out a player',()=>{
  const w=createWorld(5,'Sky',0,0),[king,h]=w.heroes
  for(const b of [king,h])Object.assign(b,{level:3,points:2})
  trial(w,king)
  w.tick=300
  assert.ok(willing(w,h,king))
  for(const b of [king,h])b.life.battles.push({opponent:b===king?h.id:king.id,faction:0,tick:300,outcome:b===king?'defended':'lost'})
  for(const m of w.civ.members)Object.assign(m,{bid:true,bout:300})
  const m=w.civ.members[1],a=w.civ.realms[0]
  assert.equal(nextContest(w,king),1500)
  Object.assign(m,{loyal:30,anger:70})
  w.tick=1499;assert.ok(!willing(w,h,king))
  w.tick=1500;assert.ok(willing(w,h,king))
  const stable=legitimacy(w,king)
  Object.assign(m,{loyal:90,anger:10})
  assert.ok(!willing(w,h,king))
  Object.assign(a,{short:1,loss:3,fatigue:60})
  assert.ok(legitimacy(w,king)<stable&&willing(w,h,king))
  w.tick=1499;assert.ok(!willing(w,h,king))
  assert.ok(trial(w,h),'direct challenge still uses the ordinary arena gates')
})
import {record} from '../src/civ.ts'
test('important events leave the recent feed exactly once and outlive ordinary turnover',()=>{
  const w=createWorld(10,'Idle',0,2)
  advance(w,1200)
  const hires=w.civ.log.filter(e=>e[1]==='commission')
  assert.equal(hires.length,2)
  record(w,'revolt',0,'trial',4,2)
  for(let i=0;i<240;i++){
    w.tick++
    if(i%2)record(w,'war',0,'dispute',2,3,0,1)
    else record(w,'defend',0,'trial',2,4)
  }
  const {archive,log}=w.civ
  assert.equal(log.length,64);assert.equal(archive.length,32)
  assert.ok(archive.some(e=>e[1]==='revolt'))
  assert.deepEqual(archive.filter(e=>e[1]==='commission'),hires)
  assert.ok(archive.every(e=>e[1]!=='defend'&&!log.includes(e)))
  assert.deepEqual(reload(w),w)
  for(const edit of [a=>a.push(a[0]),a=>a.reverse(),a=>a[0][1]='defend',a=>a[0][4]=99]){
    const bad=reload(w);edit(bad.civ.archive);assert.throws(()=>reload(bad))
  }
  const old=structuredClone(w)
  delete old.civ.archive;old.civ.v=1
  for(const m of old.civ.members){delete m.since;delete m.bout;delete m.bid}
  const upgraded=reload(old)
  assert.deepEqual(upgraded.civ.archive,[])
  for(const m of upgraded.civ.members){delete m.since;delete m.bout;delete m.bid}
  assert.deepEqual(upgraded,{...old,civ:{...old.civ,v:3,archive:[]}})
  const broken=structuredClone(w)
  delete broken.civ.archive;assert.throws(()=>reload(broken))
})
test('a third contender retains their own wait through a rival’s later challenge',()=>{
  const w=createWorld(9,'Rowan',1,1),[h,,king]=w.heroes
  Object.assign(h,{level:3,points:2});Object.assign(king,{level:3,points:2})
  trial(w,king)
  switchHero(w,{name:'Mira',race:1,affinity:2},'auto')
  const m=w.civ.members[0]
  Object.assign(m,{loyal:100,anger:0})
  h.life.battles.push({opponent:3,faction:1,tick:600,outcome:'lost'})
  king.life.battles.push({opponent:4,faction:1,tick:6600,outcome:'defended'})
  Object.assign(m,{bid:true,bout:600});w.civ.members[2].bout=6600
  king.trial=6900
  w.tick=7799;assert.ok(!willing(w,h,king),'the reigning side keeps its protection')
  w.tick=7800;assert.ok(willing(w,h,king),'only the contender’s last own bid determines accumulated wait')
})
