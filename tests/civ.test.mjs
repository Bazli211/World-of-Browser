import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,tick,switchHero,player,command,trial,install} from '../src/engine.ts'
import {load,save,slots,oldSlots,decode,stagePack} from '../src/storage.ts'
import {events,record,audit,daily,service} from '../src/civ.ts'
import {bundled} from '../src/regions.ts'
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
