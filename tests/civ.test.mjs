import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,tick,switchHero,player,command,trial,install} from '../src/engine.ts'
import {load,save,slots,oldSlots,decode,stagePack} from '../src/storage.ts'
import {events,record,audit,daily,service} from '../src/civ.ts'
import {bundled,data,neighbours} from '../src/regions.ts'
import old from './fixtures/f03-legacy-v2.json' with {type:'json'}
const fresh=(seed=1)=>createWorld(seed,'Sky',0,0)
const run=(w,n)=>{while(n-->0)tick(w,{})}
const reload=w=>decode(JSON.stringify(w))
function replay(w,n=1200){
  const a=structuredClone(w),b=reload(w)
  run(a,n);run(b,n);assert.deepEqual(a,b)
}
test('one political close per completed day, including saves on either side',()=>{
  const w=fresh()
  run(w,599);assert.equal(w.civ.day,0);replay(w)
  tick(w);assert.equal(w.civ.day,1);replay(w)
  const {civ,v,...world}=reload(old)
  assert.equal(v,3);assert.deepEqual(civ.log,[]);assert.equal(civ.day,Math.floor(old.tick/600))
  assert.deepEqual(world.crowns,old.crowns)
})
test('legacy recovery is explicit, bad versions and oversized migration leave all slots untouched',()=>{
  const raw=JSON.stringify({rev:1,world:JSON.stringify(old)})
  const db=new Map([[oldSlots[0],raw]]),store={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
  assert.equal(load(store).fallback,false)
  db.set(slots[1],'{')
  const before=new Map(db)
  assert.ok(load(store).fallback);assert.deepEqual(db,before)
  const w=load(store).w;save(store,w)
  assert.equal(db.get(oldSlots[0]),raw)
  assert.throws(()=>save(store,{...w,extra:'x'.repeat(450000)}))
  assert.throws(()=>reload({...old,extra:'x'.repeat(450000)}))
  assert.deepEqual(load(store).w,w)
  for(const edit of [c=>c.day++,c=>c.v++,c=>c.members.pop(),c=>c.realms[0].food=100,c=>c.sites[0].tier=2]){
    const b=structuredClone(w);edit(b.civ);assert.throws(()=>reload(b))
  }
})
test('two lifetime commissions preserve all eight owned slots in either order',()=>{
  for(const early of [true,false]){
    const w=createWorld(1,'Juno',0,0)
    if(early)run(w,1200)
    for(let i=1;i<8;i++)assert.ok(switchHero(w,{name:'Sky'+i,race:0,affinity:0},'dormant'))
    if(!early)run(w,1200)
    assert.equal(w.heroes.length,12)
    assert.equal(w.heroes.filter(h=>h.owned).length,8)
    const captains=w.heroes.filter(h=>w.civ.members[h.id-1].origin!==-1)
    assert.equal(captains.length,2)
    assert.equal(new Set(w.heroes.map(h=>h.name)).size,12)
    for(const h of captains){
      assert.equal(h.level,1);assert.equal(h.points,0)
      assert.equal(switchHero(w,{id:h.id},'auto'),false)
    }
    assert.equal(switchHero(w,{name:'Last',race:0,affinity:1},'auto'),false)
    assert.deepEqual(reload(w),w)
    const bad=structuredClone(w);bad.heroes[captains[0].id-1].owned=true
    assert.throws(()=>reload(bad))
    run(w,2400);assert.equal(w.heroes.length,12)
    for(const h of captains)assert.ok(h.level>=3&&Object.keys(h.build.ranks).length)
  }
})
test('unsupplied stronghold declines, recovers, and a landless faction can commission from foraging',()=>{
  const w=fresh(),c=w.civ,s=c.sites[0],a=c.realms[0],b=c.realms[1]
  w.regions[0].controller=0
  Object.assign(s,{tier:3,homes:6,unrest:30})
  w.crowns[1]=3
  let attempted=0
  const close=()=>{w.tick+=600;daily(w,new Map(),{commission(){attempted++;return 0}})}
  // No supply from a mobilized site
  c.crises.push({f:0,phase:'mobilize',king:2,id:1,start:0,due:3000})
  close();close()
  assert.equal(s.tier,2);assert.equal(a.short,2)
  c.crises=[];s.service[0]=1
  close();assert.equal(a.food,3);assert.equal(a.short,0)
  assert.equal(b.food,3);assert.equal(b.wood,3);assert.ok(attempted)
  assert.equal(s.homes,4)
})
test('daily ledger reconciles production, caps and commitments before and after reload',()=>{
  let w=fresh()
  audit.close=books=>books.forEach(({open,earned,paid,overflow,received,sent},f)=>{
    const a=w.civ.realms[f]
    assert.deepEqual([a.food,a.wood],open.map((v,i)=>v+earned[i]-paid[i]-overflow[i]+(i?0:received-sent)))
    assert.ok(a.food>=0&&a.wood>=0)
  })
  try{run(w,3600);w=reload(w);run(w,2400)}finally{delete audit.close}
})
function campaign(){
  const w=fresh(),s=w.civ.sites[0]
  w.regions[0].controller=1
  Object.assign(s,{tier:2,homes:4})
  const p={a:0,b:1,score:-40,last:0,state:'war',end:3000,shared:0,war:{att:0,site:0,start:0,progress:0}}
  w.civ.pairs.push(p)
  return w
}
test('mid-day peace extends a campaign once, including across restart, without charging for the pause',()=>{
  const w=campaign(),h=player(w)
  Object.assign(h,{level:3,points:2,renown:4})
  trial(w,h);run(w,180)
  assert.ok(command(w,h,'pact'));assert.ok(!command(w,h,'pact'))
  const p=w.civ.pairs[0]
  assert.equal(p.end,3600)
  const influence=w.regions[0].influence.slice()
  replay(w);run(w,599)
  assert.deepEqual(w.regions[0].influence,influence)
  assert.equal(p.war.progress,0)
  assert.ok(w.civ.realms.every(a=>!a.fatigue))
  assert.equal(service(w,w.heroes[1],0),false)
  tick(w);assert.ok(service(w,w.heroes[1],0))
})
test('campaign supply follows households, only one transfer and bounded deadlines survive',()=>{
  const w=campaign(),s=w.civ.sites[0],a=w.civ.realms[1]
  s.service[1]=1
  w.civ.realms[0].food=5
  let bills
  audit.close=b=>bills=b
  try{w.tick=600;daily(w,new Map(),{})}finally{delete audit.close}
  assert.equal(bills[1].unpaid,3)
  assert.equal(a.food,0);assert.equal(s.unrest,15)
  const p=w.civ.pairs[0]
  p.war.progress=3
  w.regions[0].influence[0]=8
  s.service[0]=s.pressure[0]=3
  w.tick=1199
  const b=reload(w)
  tick(w);tick(b);assert.deepEqual(w,b)
  assert.equal(s.tier,1);assert.equal(s.homes,2)
  assert.equal(w.regions[0].controller,0);assert.equal(p.state,'truce')
  assert.equal(s.protected,2400)
  for(const edit of [p=>p.b=0,p=>p.war.site=2,p=>p.war.att=1,p=>p.war.progress=4,p=>p.end=6000]){
    const bad=campaign();edit(bad.civ.pairs[0]);assert.throws(()=>reload(bad))
  }
  const bad=campaign();bad.civ.pairs.push(bad.civ.pairs[0]);assert.throws(()=>reload(bad))
})
test('an owned claimant can be reclaimed before mobilization, never during an arena trial',()=>{
  const w=fresh(),h=player(w),king=w.heroes[1]
  for(const b of [h,king])Object.assign(b,{level:3,points:2})
  trial(w,king)
  switchHero(w,{name:'Sage',race:1,affinity:1},'auto')
  w.civ.members[0].loyal=0;w.civ.members[0].days=1
  run(w,600)
  const q=w.civ.crises[0]
  assert.equal(q.id,1)
  const a=reload(w)
  assert.ok(switchHero(a,{id:1},'auto'))
  assert.equal(a.civ.crises.length,0);assert.deepEqual(a,reload(a))
  run(w,600)
  assert.equal(q.phase,'mobilize')
  run(w,600)
  assert.equal(q.phase,'trial')
  assert.ok(!switchHero(w,{id:1},'auto'))
  replay(w)
  run(w,240)
  assert.equal(w.civ.crises.length,0)
  assert.ok(w.civ.log.some(e=>['revolt','repel'].includes(e[1])))
  assert.ok(switchHero(w,{id:1},'auto'))
})
test('mobilization waits for tick 900 of protection for either human seat',()=>{
  for(const guest of [false,true]){
    const w=fresh()
    switchHero(w,{name:'Mira',race:1,affinity:2},'auto');switchHero(w,{id:1},'auto')
    const f=+guest,king=w.heroes[guest?3:0],h=w.heroes[1+f]
    for(const b of [king,h])Object.assign(b,{level:3,points:2})
    trial(w,king)
    w.tick=2398;w.civ.day=3;king.trial=2400
    w.civ.crises.push({f,king:king.id,id:h.id,start:600,due:1800,phase:'mobilize',back:1,oppose:1})
    const seats=new Map([[4,{}]])
    tick(w,{},seats)
    assert.equal(w.duels.length,0)
    tick(w,{},seats)
    assert.ok(w.duels.some(d=>d.faction===f))
    assert.equal(w.civ.crises[0].phase,'trial')
    assert.deepEqual(reload(w),w)
  }
})
import {factionPack} from './faction-pack.mjs'
import {contact,treaty} from '../src/civ.ts'
import {story,banner} from '../src/chronicle.ts'
test('paired protections are local, simultaneous rivals can reserve only one war per site',()=>{
  const w=stagePack(fresh(),factionPack(1,1)),c=w.civ,s=c.sites[0],area=w.regions[0]
  const visitor=player(w)
  assert.ok(command(w,visitor,'pledge-test.polity1:house0'))
  area.controller=1;s.tier=1;s.homes=2
  const left=contact(w,0,1),right=contact(w,1,2)
  Object.assign(left,{state:'truce',end:600})
  w.tick=599
  assert.equal(service(w,w.heroes[1],0),false)
  assert.ok(service(w,visitor,0));assert.ok(!treaty(w,2,1))
  assert.equal(area.controller,1)
  w.tick=600
  assert.ok(service(w,w.heroes[1],0))
  for(const a of [0,2]){
    c.realms[a].claim=0;c.realms[a].streak=1
    area.influence[a]=7;s.service[a]=s.pressure[a]=3
  }
  left.score=right.score=-60
  daily(w,new Map(),{})
  assert.equal(c.pairs.filter(p=>p.war).length,1)
  assert.equal(area.controller,1)
  assert.deepEqual(w,reload(w))
  const wrong=reload(w),p=wrong.civ.pairs.find(p=>p.b===1&&!p.war||p.a===1&&!p.war)
  Object.assign(p,{state:'war',end:3600,war:{att:p.a===1?2:0,site:0,start:600,progress:0}})
  assert.throws(()=>reload(wrong))
})
test('chronicler rolls once at event 65 and resolves names through compatible revisions',()=>{
  const pack=factionPack(2,1),w=stagePack(fresh(),pack)
  for(let i=0;i<65;i++){w.tick=i;record(w,'aid',2,'relief',0,2,-1,0,1)}
  assert.equal(w.civ.log[0][0],1)
  const next=structuredClone(pack);next.version++;next.factions[0].name='ABCDEFGHIJKLMNOPQRSTUVWX'
  const b=stagePack(w,next)
  assert.ok(story(b,b.civ.log[0]).includes(next.factions[0].name))
  assert.match(banner(w,0),/Frontier/)
  const bad=reload(w);bad.civ.log[3][0]=0;assert.throws(()=>reload(bad))
})
test('abandonment waits three unprotected days and a returning member resets stewardship',()=>{
  const w=stagePack(fresh(),factionPack(1,1)),r=w.regions[0],s=w.civ.sites[0]
  r.controller=2;s.tier=1;s.homes=2
  function close(){w.tick+=600;daily(w,new Map(),{trial:()=>'',commission:()=>0})}
  w.pactUntil=600;close();close();close()
  assert.equal(r.controller,2)
  assert.ok(command(w,player(w),'pledge-test.polity1:house0'))
  close();assert.equal(s.empty,0)
  assert.ok(command(w,player(w),'pledge-'+data.factions[0].id))
  close();close();assert.equal(r.controller,2)
  close();assert.equal(r.controller,-1);assert.equal(s.tier,0)
})
test('a stalled claimant stands down once without overriding protection or granting a title',()=>{
  const w=fresh(),king=player(w),h=w.heroes[1]
  for(const b of [king,h])Object.assign(b,{level:3,points:2})
  trial(w,king)
  w.tick=3599;w.civ.day=5;king.trial=3750
  w.civ.crises.push({f:0,king:1,id:2,start:600,due:1800,phase:'mobilize',back:1,oppose:1})
  const a=reload(w)
  tick(a);tick(a)
  assert.equal(a.civ.crises.length,0)
  assert.equal(a.crowns[0],1)
  assert.equal(a.civ.log.filter(e=>e[1]==='standdown').length,1)
  assert.equal(a.heroes[1].wins,0)
})
test('a supplied but absent attacker gains nothing and a tied campaign expires after five closes',()=>{
  const w=campaign(),p=w.civ.pairs[0],{sites:[s],realms}=w.civ
  install(w,bundled)
  w.heroes[1].regionId=bundled.region.id
  for(const f of realms)f.food=99
  for(let i=1;i<=5;i++){
    w.tick=i*600
    // First close has an absent attacker and no on-site defender, then equal pressure.
    w.heroes[1].regionId=w.heroes[2].regionId=i===1?bundled.region.id:w.regions[0].id
    if(i>1){s.service.fill(3);s.pressure.fill(3);w.regions[0].influence.fill(6)}
    daily(w,new Map(),{commission:()=>0,trial:()=>'',pledge:()=>false})
    if(i<5)assert.equal(p.war.progress,0)
  }
  assert.equal(p.state,'truce');assert.equal(p.end,4800)
  assert.ok(w.civ.log.some(e=>e[1]==='peace'&&e[7]==='deadline'))
})
test('near-limit legacy imports and rejected pack revisions cannot consume either stored revision',()=>{
  const w=stagePack(fresh(),factionPack(0,1)),db=new Map(),store={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
  save(store,w);tick(w);save(store,w)
  const prior=new Map(db),copy=structuredClone(w)
  const big={...old,padding:''}
  big.padding='a'.repeat(511990-JSON.stringify(big).length)
  assert.throws(()=>reload(big))
  const bad=factionPack(0,1);bad.version++;bad.factions[0].id+='x'
  assert.throws(()=>stagePack(w,bad))
  assert.deepEqual(w,copy);assert.deepEqual(db,prior)
  // Simulate the storage provider throwing before the alternate slot is written.
  assert.throws(()=>save({...store,setItem(){throw Error('quota')}},w))
  assert.deepEqual(load(store).w,w)
})
test('a captain commissioned near a blocked camp is deferred without charging the faction',()=>{
  const w=fresh()
  run(w,1199)
  const r=w.regions[0],tiles=data.region.camps.flatMap(p=>[p,...neighbours(r,p)])
  tiles.forEach((p,i)=>Object.assign(r.beasts[i],{x:p.x,y:p.y,spawn:0,move:1500,hp:100}))
  for(const b of r.beasts)b.strike=1500
  tick(w)
  assert.equal(w.heroes.length,3)
  assert.ok(w.civ.realms.every(a=>a.food===6&&a.wood===4))
  assert.equal(w.civ.counts[events.indexOf('commission')],0)
})
