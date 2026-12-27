import test from 'node:test'
import assert from 'node:assert/strict'
import {modules} from './stops.mjs'
import {steer} from '../../src/steering.ts'
import {closeCrossings} from '../../src/generated.ts'
const e=await modules()

// Observer-only schedules use a real Basin entrance and a synthetic clock.
// They do not tick AI or change the terrain to manufacture a detour.
function enter(size=256,policy='encounters'){
  const prep=e.prepareFrontier(1305,size,'Rowan',0,0,false,policy)
  while(!prep.stage.slice()){}
  const w=prep.finish(),r=w.regions[1],h=e.player(w),home=w.regions[0].id
  for(let n=0;n<11;n++)e.tick(w,{travel:r.id})
  assert.equal(h.regionId,r.id)
  const gate=e.gates(w.regions,r.id).find(g=>g.to===home)
  return {w,r,h,home,gate}
}

function schedule({w,h,home,gate},position,at,{point=false,start=1}={}){
  const watch=e.trailWatch()
  h.level=start
  for(let n=1;n<=100;n++){
    w.tick++
    h.x=gate.x+position(n)
    if(n===at)h.level++
    const warning=point?watch.observe(w,gate):watch.observe(w,undefined,home)
    if(warning)return [n,warning]
  }
  assert.fail('A repeating route must eventually stop')
}

test('A promotion cannot renew a stationary, two-tile or three-tile obstruction',()=>{
  const ctx=enter(),{r,gate}=ctx
  r.beasts=[]
  for(const occupied of [false,true]){
    if(occupied)r.beasts.push({x:gate.x,y:gate.y,spawn:0})
    for(const tiles of [1,2,3]){
      const position=n=>1+(n-1)%tiles
      const expected=schedule(ctx,position,0)
      assert.equal(expected[0],tiles+24)
      assert.match(expected[1],occupied?/creature/:/blocked/)
      for(let at=2;at<=25;at++)assert.deepEqual(schedule(ctx,position,at),expected)
    }
  }
})

test('A new short loop on entry to a reversal earns no extra observations',()=>{
  const ctx=enter()
  for(const tiles of [2,3]){
    const path=n=>n<=14?n:14-(n-14)%tiles
    for(const at of [0,14,15,16,17,30,38])assert.equal(schedule(ctx,path,at)[0],38)
  }
})

test('Only gate routing with a starter axis can recognize a promoted retrace',()=>{
  // 16 distinct approach tiles followed by 15 reverse steps. Two ticks
  // per move. Promotion can occur on the last step, its cooldown or the turn.
  const path=n=>Math.max(1,16-Math.abs(16-Math.ceil(n/2)))
  for(const [size,policy,eligible] of [[128,'encounters',false],[256,'legacy',false],[256,'encounters',true],[1000,'encounters',true]]){
    const ctx=enter(size,policy)
    assert.equal(schedule(ctx,path,0)[0],55)
    for(const at of [31,32,33]){
      assert.equal(schedule(ctx,path,at)[0],eligible?85:55)
      assert.equal(schedule(ctx,path,at,{point:true})[0],55)
      assert.equal(schedule(ctx,path,at,{start:2})[0],55)
    }
  }
})

test('Point, gate, replacement, actor, fall, arrival and cancellation start independent walks',async()=>{
  const {w,r,h,gate,home}=enter()
  h.x++
  const saved=await e.encode(w)
  for(const kind of ['point','replace','actor','fall','arrival','cancel','reset','different']){
    let world=w,point,route=home
    const watch=e.trailWatch()
    for(let n=1;n<=49;n++){
      if(n===25){
        if(kind==='point'){route=undefined;point=gate}
        if(kind==='replace')world=await e.decode(saved)
        if(kind==='actor'){
          const other=w.heroes.find(a=>a!==h)
          Object.assign(other,{mode:'active',regionId:r.id,x:h.x,y:h.y})
          h.mode='auto'
        }
        if(kind==='fall')h.falls++
        if(kind==='arrival')watch.observe(w,{x:h.x,y:h.y})
        if(kind==='cancel')watch.observe(w)
        if(kind==='reset')watch.reset()
        if(kind==='different'){route=undefined;point={x:h.x+2,y:h.y}}
      }
      world.tick++
      const issue=watch.observe(world,point,route)
      if(n===49)assert.match(issue,/blocked/,kind)
      else assert.equal(issue,undefined,kind+' '+n)
      for(let repeat=0;repeat<4;repeat++)assert.equal(watch.observe(world,point,route),undefined)
    }
    if(kind==='actor'){e.player(w).mode='auto';h.mode='active'}
  }
})

test('Closed means closed even on promotion. A failed draft cannot spend an observation',()=>{
  const {w,h,home,r,gate}=enter(),watch=e.trailWatch()
  const index=e.ground(r),bridges=index.sites.filter(s=>s.kind==='bridge')
  const target=index.sites.find(s=>s.name==='Sun Spire')
  closeCrossings(w,r,bridges.map(s=>s.id))
  w.tick++;h.level++
  assert.match(watch.observe(w,target),/closed/)
  closeCrossings(w,r,[])
  h.x=gate.x+1
  for(let i=1;i<=25;i++){
    const ready={...w,tick:w.tick+1}
    const step=attack=>{const {dx,dy}=steer(ready,r,h,{travel:home,attack});return [dx,dy]}
    assert.deepEqual(step(false),step(true))
    if(i===24){
      const same=index.same,was=w.tick
      try{
        index.same=()=>{throw Error('Unavailable')}
        assert.throws(()=>e.tick(w,{travel:home}),/Unavailable/)
        assert.equal(w.tick,was)
        assert.equal(watch.observe(w,undefined,home),undefined)
      }finally{index.same=same}
    }
    w.tick++
    const issue=watch.observe(w,undefined,home)
    if(i<25)assert.equal(issue,undefined)
    else assert.match(issue,/blocked/)
  }
})

test('Actual peaceful obstruction at 145 still pauses. Two retreat ticks allow a return at 777',()=>{
  const d=e.prepareFrontier(1315,128,'Rowan',0,0)
  while(!d.stage.slice()){}
  const w=d.finish(),r=w.regions[1],h=e.player(w),watch=e.trailWatch()
  const goal=e.ground(r).sites.find(s=>s.name==='Sun Spire')
  let paused,arrival
  while(w.tick<800){
    const cmd=h.regionId!==r.id?{travel:r.id}:arrival||paused&&w.tick<paused+2?{travel:w.regions[0].id}:{goal}
    e.tick(w,cmd)
    if(h.regionId!==r.id){if(arrival||h.falls)break;continue}
    e.signpost(r,h)
    if(!arrival&&!e.dist(h,goal)){arrival=w.tick;watch.reset();continue}
    const issue=watch.observe(w,cmd.goal,cmd.travel)
    if(issue){
      assert(!paused)
      assert.match(issue,/blocked/)
      paused=w.tick
      watch.reset()
    }
  }
  assert.deepEqual([paused,arrival,w.tick,h.regionId,h.falls,h.kills],[145,411,777,w.regions[0].id,0,0])
})

test('Combat input, successful skill use and another level do not refresh a stalled gate order',()=>{
  for(const mode of ['held','released','alternating']){
    const {w,h,home}=enter(),watch=e.trailWatch()
    h.level=2;h.points=1;h.move=w.tick+100
    assert(e.command(w,h,'learn:wob.base:block'))
    assert(e.command(w,h,'slot:0:wob.base:block'))
    for(let n=1;n<=25;n++){
      if(n===24)h.level=3
      const attack=mode==='held'||(mode==='alternating'&&n%2===1)
      e.tick(w,{travel:home,attack,slot:n===23?0:undefined})
      const issue=watch.observe(w,undefined,home)
      if(n<25)assert.equal(issue,undefined)
      else assert.match(issue,/blocked/)
    }
    assert(h.build.ready['wob.base:block']>w.tick)
  }
})
