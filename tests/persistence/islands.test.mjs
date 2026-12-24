// D.1 isolation and independent E preflight kit through the real portable
// codec. The original navigation fixtures remain separate controls.
import test from 'node:test'
import assert from 'node:assert/strict'
import {tick,maxHP,install,switchHero,createWorld} from '../../src/engine.ts'
import {fixedLanding,landing,ground,live,camp,reader,bundled} from '../../src/regions.ts'
import {registerAddon} from '../../src/extensions.ts'
import {arrive} from '../../src/exploration.ts'
import {landscape} from '../../src/landscape.ts'
import {stageRegion,closeCrossings} from '../../src/generated.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import {island,defeat,due,ambush} from '../navigation/island.mjs'
import moon from '../../content/packs/moonrise.json' with {type:'json'}

const seeds=[1,21,28,20261224]
const credit=h=>[h.kills,h.mastery,h.gold,h.xp,h.level,h.renown,h.ore]
const wire=w=>JSON.stringify(w)

// D.1 suppresses other actors while constructing the boundary state. Replace
// just these artificial sentinels with legal timers and autonomous rivals on
// BOTH branches before taking the first checkpoint. Never relax import rules.
function ready(w){
  for(const h of w.heroes.slice(1,3)){
    assert.equal(h.owned,false)
    Object.assign(h,{mode:'auto',nextTrip:w.tick+1000})
  }
  for(const r of w.regions)for(const b of r.beasts){
    if(b.spawn===9999||b.spawn===99999)b.spawn=r.clock+34
    if(b.move===9999)b.move=r.clock+60
    if(b.strike===9999)b.strike=r.clock+11
  }
}
async function checkpoint(w){
  const original=wire(w)
  const raw=await encode(w),other=await decode(raw)
  assert.equal(wire(w),original)
  assert.equal(wire(other),original)
  assert.notEqual(ground(w.regions[1]),ground(other.regions[1]))
  return other
}
function compare(w,other,run=tick){
  const events=run(w)
  ground(other.regions[1]).router.evict()
  assert.deepEqual(run(other),events)
  assert.equal(wire(other),wire(w))
  return events
}
// Save immediately before the event, on the committed boundary and one tick
// later. The control is never reloaded. Every resumed step must agree.
async function boundary(w,check){
  let recovered=await checkpoint(w)
  const fx=compare(w,recovered)
  check(fx)
  recovered=await checkpoint(recovered)
  compare(w,recovered)
  recovered=await checkpoint(recovered)
  compare(w,recovered)
}

test('E4 all 48 D.1 lair and camp boundaries resume without reopening a bridge',async()=>{
  const rows=[]
  for(const seed of seeds)for(const closed of [0,2,3]){
    for(const active of [false,true]){
      const s=island(seed),{w,r,h,boss,site}=s
      if(active)defeat(s)
      else Object.assign(boss,{hp:0,spawn:1})
      const deadline=due(s,closed),earned=credit(h)
      ready(w)
      assert.equal(landing(r,site),closed<3)
      assert.ok(ground(r).same(site,{x:69,y:site.y}))
      await boundary(w,()=>{
        assert.deepEqual([w.tick,r.clock,boss.spawn,boss.hp],[active?601:4,deadline,0,180])
        assert.deepEqual(live(r,site),[boss])
        assert.equal(deadline,active?601:1)
        assert.deepEqual([h.kills,h.mastery],active?[1,1]:[0,0])
        rows.push({seed,closed,active,tick:w.tick,deadline})
      })
      assert.deepEqual(credit(h),earned)
      assert.equal(r.roadblocks?.length??0,closed)
    }
    for(const east of [false,true]){
      const s=island(seed,{howler:false,east}),{w,r,h}=s
      ambush(s,closed)
      ready(w)
      const home=camp(r,h.homeCamp)
      assert.equal(landing(r,home),!east||closed<3)
      assert.equal(ground(r).same(home,h),east||closed<3)
      await boundary(w,fx=>{
        assert.equal(fx.filter(f=>f.kind==='wound').length,1)
        assert.deepEqual([w.tick,h.falls,h.x,h.y,h.hp],[1,1,home.x,home.y,maxHP(h)])
        rows.push({seed,closed,east,tick:w.tick,falls:h.falls})
      })
      assert.equal(w.news.filter(n=>n.msg.includes('recovered at camp')).length,1)
      assert.equal(r.roadblocks?.length??0,closed)
    }
  }
  assert.equal(rows.length,48)
  console.log('E4 isolation',JSON.stringify(rows))
})

test('E4 a quiet real-kill clock returns at world tick 2400, exactly once',async()=>{
  const s=island(),{w,r,h,boss,site}=s
  defeat(s)
  const earned=credit(h)
  Object.assign(h,{regionId:w.regions[0].id,x:5,y:10})
  arrive(w,h)
  due(s)
  Object.assign(r.beasts[0],site,{spawn:0,hp:24,move:9999,strike:9999})
  ready(w)
  await boundary(w,()=>{
    assert.deepEqual([w.tick,r.clock,boss.hp,boss.spawn],[2400,601,180,0])
    assert.deepEqual(live(r,site),[boss])
    assert.ok(ground(r).same(r.beasts[0],site)&&!landing(r,r.beasts[0]))
  })
  assert.deepEqual(credit(h),earned)
})

// A tiny authored corridor inside a mixed world lets us fill *every* legal
// eviction cell without replacing the terrain reader. x=4 is the gateway,
// x=8 is occupied by the hero. The remaining cells border protected camps.
test('E4 a fully crowded lair keeps its overdue deadline across a save and retries with Basin sealed',async()=>{
  const {w,h,r,bridges}=island(21,{howler:false})
  const map=structuredClone(bundled)
  map.id='wob.narrow'
  map.region={id:'wob.narrow:hall',name:'Hall',width:11,height:9,biome:'forest',capacity:1,
    camps:[{x:2,y:4},{x:6,y:4}],species:[],pool:['wob.base:mossling'],
    layout:Array.from({length:9},(_,i)=>i===4?'#.........#':'###########')}
  map.link.exit={x:7,y:8}
  map.link.entry={x:4,y:4}
  const hall=install(w,map),visitor=hall.beasts[0]
  visitor.x=2
  const addon=structuredClone(moon)
  addon.requires[map.id]=1
  const site={x:9,y:4}
  Object.assign(addon.bosses[0],site,{region:hall.id})
  registerAddon(w,addon)
  const boss=hall.beasts[1]
  Object.assign(h,{regionId:hall.id,x:8,y:4})
  arrive(w,h)
  Object.assign(visitor,{hp:0,spawn:99999})
  boss.hp=1
  tick(w,{prey:boss.id,attack:true})
  assert.deepEqual([h.kills,boss.spawn],[1,601])
  const earned=credit(h)
  closeCrossings(w,r,bridges)
  while(w.tick<600)tick(w)
  Object.assign(visitor,site,{hp:24,spawn:0,move:9999,strike:9999})
  ready(w)
  let copy=await checkpoint(w)
  compare(w,copy)
  assert.deepEqual([hall.clock,boss.spawn,boss.hp],[601,601,0])
  copy=await checkpoint(copy)
  compare(w,copy)
  assert.deepEqual([hall.clock,boss.spawn,boss.hp],[602,601,0])
  copy=await checkpoint(copy)
  compare(w,copy,world=>tick(world,{dx:-1}))
  assert.deepEqual([hall.clock,boss.spawn,boss.hp,visitor.x,h.x],[603,0,180,8,7])
  assert.deepEqual(live(hall,site),[boss])
  assert.equal(r.roadblocks.length,3)
  assert.deepEqual(credit(h),earned)
})

// Inject failures into the decoded world, never into the loader. Each fixed
// site checks both the current tile and a private static-connectivity lookup.
// Count the latter at the public index boundary, separately from tile reads.
function observe(w){
  const r=w.regions[1],source=r[reader],index=ground(r),same=index.staticSame
  const trace=[]
  let fault=0
  function stop(kind,x,y){
    trace.push([kind,x,y])
    return trace.length===fault
  }
  r[reader]=Object.assign((x,y)=>stop('tile',x,y)?undefined:source(x,y),source)
  index.staticSame=(q,...args)=>{
    if(stop('static',q.x,q.y))throw Error('Unavailable static terrain')
    return same(q,...args)
  }
  return {trace,arm(n){trace.length=0;fault=n;index.router.evict()}}
}
async function failedThenRetry(w,run,interruptions){
  const clean=await checkpoint(w),retry=await checkpoint(w)
  const control=observe(clean),test=observe(retry)
  const original=wire(retry)
  const events=run(clean)
  const points=interruptions(control.trace)
  for(const n of points){
    test.arm(n)
    assert.throws(()=>run(retry),/unavailable/i)
    assert.deepEqual(test.trace,control.trace.slice(0,n))
    assert.equal(wire(retry),original)
  }
  test.arm(0)
  assert.deepEqual(compare(w,retry,run),events)
  assert.deepEqual(test.trace,control.trace)
  assert.equal(wire(clean),wire(w))
  const fixed=points.filter(n=>control.trace[n-1][0]==='static').length
  return {retry,events,failures:{fixed,tile:points.length-fixed}}
}
const every=trace=>trace.map((_,i)=>i+1)

test('E4 all fourteen isolated read failures roll back on a restored snapshot and then retry',async()=>{
  const rows=[]
  for(const scenario of ['boss','quiet','camp']){
    const east=scenario==='camp'
    const s=island(21,{howler:!east,east}),{w,r,boss,h,site}=s
    if(east)ambush(s)
    else{
      if(scenario==='boss')defeat(s)
      else Object.assign(boss,{hp:0,spawn:1})
      due(s)
      Object.assign(r.beasts[0],site,{hp:24,spawn:0,move:9999,strike:9999})
    }
    ready(w)
    const {retry,failures}=await failedThenRetry(w,tick,every)
    assert.equal(failures.fixed+failures.tile,east?2:6)
    if(east)assert.equal(h.falls,1)
    else assert.deepEqual(live(r,site),[boss])
    for(let i=0;i<12;i++)compare(w,retry)
    rows.push({scenario,...failures})
  }
  console.log('E4 isolated faults',JSON.stringify(rows))
})

// Match the independent simultaneous.mjs and double.mjs maps and commands.
// These are authored pack camps, not replacements for the landmark list.
function combined(seed,two){
  const p=landscape(seed,128,128),map=structuredClone(bundled)
  const spans=p.sites.filter(s=>s.kind==='bridge'||s.kind==='pass'),y=spans[0].y
  const site={x:70,y},camps=two?[{x:64,y},{x:76,y}]:[{x:74,y},{x:29,y:10}]
  map.id='wob.frontier'
  map.region={id:p.id,name:'Basin',width:80,height:40,biome:'forest',capacity:16,camps,species:[],pool:['wob.base:mossling'],
    layout:Array.from({length:40},(_,i)=>!i||i===39?'#'.repeat(80):'#'+'.'.repeat(78)+'#')}
  const w=createWorld(seed,two?'Lark':'Ira',0,0)
  install(w,map)
  const addon=structuredClone(moon)
  addon.requires[map.id]=1
  Object.assign(addon.bosses[0],site,{region:p.id})
  registerAddon(w,addon)
  if(two){
    assert.ok(switchHero(w,{name:'Mist',race:1,affinity:1},'auto'))
    assert.ok(switchHero(w,{id:1},'auto'))
  }
  w.heroes[1].mode=w.heroes[2].mode='dormant'
  const stage=stageRegion(w,w.regions[1],p,true)
  while(!stage.slice()){}
  const r=stage.commit(),boss=r.beasts[16]
  for(const a of w.regions)for(const b of a.beasts)if(!b.boss)Object.assign(b,{hp:0,spawn:99999})
  return {w,r,boss,site,camps,ids:spans.map(s=>s.id),y}
}

test('E4 sixteen sealed worlds retry the joint camp and boss action after 48 interruptions',async()=>{
  const rows=[]
  for(const seed of [1,2,3,7,11,15,21,28,37,41,44,52,83,20261224,4294967294,4294967295]){
    const {w,r,boss,site,camps,ids,y}=combined(seed,false)
    const h=w.heroes[0],home=camps[0]
    Object.assign(h,{regionId:r.id,x:69,y})
    arrive(w,h)
    boss.hp=1
    tick(w,{prey:16,attack:true})
    assert.deepEqual([h.kills,h.mastery,boss.spawn],[1,1,601])
    const earned=credit(h)
    closeCrossings(w,r,ids)
    while(w.tick<600)tick(w)
    assert.ok(!landing(r,home)&&!landing(r,site))
    Object.assign(h,{x:76,y,hp:1})
    // The preflight used 30 HP on a 24 HP Mossling. Keep the real species cap.
    Object.assign(r.beasts[0],{x:77,y,move:0,strike:0,hp:24,spawn:0})
    Object.assign(r.beasts[1],site,{move:9999,strike:9999,hp:24,spawn:0})
    ready(w)
    const {failures}=await failedThenRetry(w,tick,trace=>{
      const recovery=trace.findIndex(([,x,row])=>x===home.x&&row===y)
      const lair=trace.findIndex(([kind,x,row],i)=>kind==='tile'&&x===site.x&&row===y&&i>recovery)
      assert.ok(recovery>=0&&lair>recovery)
      return Array(3).fill(lair+1)
    })
    assert.equal(failures.tile,3)
    assert.deepEqual([w.tick,r.clock,r.roadblocks.length,h.falls,h.x,h.y,h.hp,boss.hp,boss.spawn],
      [601,601,6,1,home.x,home.y,maxHP(h),180,0])
    assert.deepEqual(live(r,site),[boss])
    assert.deepEqual(credit(h),earned)
    rows.push({seed,...failures,tick:w.tick,falls:h.falls,kills:h.kills})
  }
  console.log('E4 combined',JSON.stringify(rows))
})

test('E4 twelve two-seat day boundaries replay after 120 interruptions and 720 follow-up ticks',async()=>{
  const rows=[]
  const inputs=new Map([[4,{}]]),run=w=>tick(w,{},inputs)
  for(const seed of [0,53,61,89,97,123,777,0x7fffffff,0x80000000,0xfffffffe,0xffffffff,20261225]){
    const {w,r,boss,site,camps,ids,y}=combined(seed,true)
    const [a,,,b]=w.heroes
    Object.assign(boss,{hp:1,move:9999,strike:9999})
    for(const h of [a,b]){
      Object.assign(h,camps[h.homeCamp],{regionId:r.id})
      arrive(w,h)
    }
    while(w.tick<599)run(w)
    a.x=69
    tick(w,{prey:16,attack:true},inputs)
    assert.deepEqual([w.tick,r.clock,boss.spawn,a.kills,a.mastery],[600,600,1200,1,1])
    const earned=credit(a)
    closeCrossings(w,r,ids)
    while(w.tick<1199)run(w)
    for(const q of [site,...camps])assert.ok(!landing(r,q)&&fixedLanding(r,q))
    a.x=67;b.x=73;a.hp=b.hp=1
    for(const [i,x] of [66,74,70].entries())Object.assign(r.beasts[i],{x,y,move:i===2?9999:0,strike:i===2?9999:0,hp:20,spawn:0})
    ready(w)
    const {events,retry,failures}=await failedThenRetry(w,run,every)
    assert.equal(failures.fixed+failures.tile,10)
    assert.equal(events.filter(e=>e.kind==='wound').length,2)
    for(const h of [a,b]){
      const c=camps[h.homeCamp]
      assert.deepEqual([h.hp,h.falls,h.x,h.y],[maxHP(h),1,c.x,c.y])
    }
    assert.deepEqual([w.tick,r.clock,boss.hp,boss.spawn,r.roadblocks.length,w.civ.day],[1200,1200,180,0,6,2])
    assert.deepEqual(live(r,site),[boss])
    assert.deepEqual(credit(a),earned)
    const committed=await checkpoint(retry)
    for(let j=0;j<60;j++){
      if(j===30)for(const v of [w,committed])closeCrossings(v,v.regions[1],[])
      compare(w,committed,run)
    }
    rows.push({seed,...failures,tick:1200,falls:[a.falls,b.falls],kills:a.kills,followup:60})
  }
  console.log('E4 two seats',JSON.stringify(rows))
})
