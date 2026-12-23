import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,tick} from '../../src/engine.ts'
import {stageRegion} from '../../src/generated.ts'
import {stagePack} from '../../src/storage.ts'
import {bossesIn} from '../../src/extensions.ts'
import {ground,landing,spec} from '../../src/regions.ts'
import moon from '../../content/packs/moonrise.json' with {type:'json'}

function world(seed=21,count=1){
  const w=createWorld(seed,'Ira',0,3)
  if(!count)return w
  const pack=structuredClone(moon)
  // The second lair deliberately coincides with fixed starter zero.
  if(count===2)pack.bosses.push({...pack.bosses[0],id:'wob.moonrise:stag',name:'Dusk Stag',x:9,y:10})
  return stagePack(w,pack)
}
function prepare(w,initial,rows=w.regions[0].terrain,read=(x,y)=>rows[y][x]){
  const r=w.regions[0]
  return stageRegion(w,r,{width:r.width,height:r.height,seed:r.seed,version:1,revision:2,
    entry:{x:5,y:10},sites:[],read,page:(cx,cy)=>Uint8Array.from({length:1024},
      (_,i)=>rows[cy*32+(i>>5)]?.charCodeAt(cx*32+i%32)||0)},initial)
}
function finish(d){
  while(!d.slice()){}
  return d.commit()
}
function check(w,r){
  const capacity=spec(r).capacity,defs=bossesIn(w,r)
  assert.equal(r.beasts.length,capacity+defs.length)
  assert.deepEqual(r.beasts.slice(capacity).map(b=>b.boss),defs.map(d=>d.id))
  for(const [i,b] of r.beasts.entries()){
    assert.equal(b.id,i)
    if(!b.spawn)assert.ok(landing(r,b))
  }
}
function unchanged(w,run,reason){
  const old=w.regions[0],before=JSON.stringify(w),index=ground(old),boss=old.beasts.at(-1)
  assert.throws(run,reason)
  assert.equal(JSON.stringify(w),before)
  assert.equal(w.regions[0],old)
  assert.equal(old.beasts.at(-1),boss)
  assert.equal(ground(old),index)
  if(index)assert.ok(index.ready&&index.same({x:5,y:10}))
}
for(const initial of [false,true]){
  test('Moonrise survives commit and tick, five review seeds, initial='+initial,()=>{
    for(const seed of [1,7,21,42,83]){
      const w=world(seed),before=w.regions[0].beasts.at(-1)
      const r=finish(prepare(w,initial))
      check(w,r)
      assert.equal(r.beasts[16],before)
      tick(w)
      check(w,r)
      assert.equal(r.beasts[16],before)
    }
  })
  test('zero and multiple definitions, displaced wound and repeated rebuilds, initial='+initial,()=>{
    for(const count of [0,2]){
      const w=world(21,count),rows=w.regions[0].terrain
      const bosses=w.regions[0].beasts.slice(16)
      if(count)Object.assign(bosses[0],{x:25,y:10,hp:73,rooted:12,burned:9,source:1,assist:{id:1,until:33}})
      const exact=structuredClone(bosses)
      for(let k=0;k<3;k++){
        const r=finish(prepare(w,initial,rows))
        check(w,r)
        assert.deepEqual(r.beasts.slice(16),exact)
        bosses.forEach((b,i)=>assert.equal(r.beasts[16+i],b))
        if(initial&&count)for(const p of [...bosses,...bossesIn(w,r)])
          assert.ok(!r.beasts.slice(0,16).some(b=>b.x===p.x&&b.y===p.y))
      }
    }
  })
  test('a dead boss waits for its existing local deadline, initial='+initial,()=>{
    const w=world(),boss=w.regions[0].beasts[16]
    Object.assign(boss,{hp:0,spawn:3})
    const r=finish(prepare(w,initial))
    for(let i=0;i<2;i++){
      tick(w)
      assert.deepEqual([boss.hp,boss.spawn],[0,3])
      check(w,r)
    }
    tick(w)
    assert.deepEqual([boss.hp,boss.spawn,boss.x,boss.y],[180,0,22,5])
    check(w,r)
  })
  test('a paid bolt keeps its wounded boss target and hits once, initial='+initial,()=>{
    const w=world(),r=w.regions[0],boss=r.beasts[16]
    Object.assign(boss,{hp:30,move:50,strike:50})
    r.bolts.push({target:16,owner:1,origin:{x:21,y:5},path:[{x:22,y:5}]})
    const after=finish(prepare(w,initial))
    assert.equal(after.beasts[after.bolts[0].target],boss)
    assert.equal(tick(w).filter(f=>f.kind==='hit').length,1)
    assert.ok(boss.hp>0&&boss.hp<30)
    assert.equal(after.bolts.length,0)
    assert.equal(tick(w).filter(f=>f.kind==='hit').length,0)
  })
  test('blocked lair or live position rejects the whole proposal, initial='+initial,()=>{
    for(const [x,y] of [[22,5],[25,10]]){
      const w=world(),r=w.regions[0],rows=r.terrain.map(row=>[...row])
      Object.assign(r.beasts[16],{x:25,y:10})
      rows[y][x]='#'
      unchanged(w,()=>finish(prepare(w,initial,rows.map(row=>row.join('')))))
    }
  })
  test('missing, duplicate, swapped or invalid boss slots fail closed, initial='+initial,()=>{
    for(const corrupt of [
      a=>a.pop(),a=>a.push({...a[16],id:18}),a=>a[16].boss=a[17].boss,
      a=>{[a[16],a[17]]=[a[17],a[16]]},a=>a[16].id=12,a=>a[16].hp=0
    ]){
      const w=world(21,2)
      corrupt(w.regions[0].beasts)
      unchanged(w,()=>finish(prepare(w,initial)))
    }
  })
}
test('fresh population creates each boss once in pack registration order',()=>{
  const w=world(21,2),r=w.regions[0],expected=structuredClone(r.beasts.slice(16))
  r.beasts=[]
  const next=finish(prepare(w,true))
  check(w,next)
  assert.deepEqual(next.beasts.slice(16),expected)
})
test('late target failures preserve live RNG, journeys, index, boss identity and cooldowns',()=>{
  for(const [initial,target] of [[true,0],[true,99],[false,99]]){
    const w=world(),rows=w.regions[0].terrain
    const old=finish(prepare(w,false))
    w.heroes[0].journey='test:trip'
    w.heroes[0].exploration.target='test:destination'
    w.heroes[0].cooldown=8
    old.bolts.push({target,owner:1,origin:{x:21,y:5},path:[{x:22,y:5}]})
    let reads=0
    const draft=prepare(w,initial,rows,(x,y)=>{reads++;return rows[y][x]})
    while(!draft.slice()){}
    unchanged(w,()=>draft.commit())
    assert.ok(reads>=16)
    assert.equal(draft.status,'Generation failed')
    unchanged(w,()=>draft.commit())
  }
})
test('real shot across two rebuilds gives one kill and a single 600-clock respawn',()=>{
  const w=world(),old=w.regions[0],rows=old.terrain,h=w.heroes[0],boss=old.beasts[16]
  for(const other of w.heroes.slice(1))other.mode='dormant'
  Object.assign(h,{x:20,y:5})
  boss.hp=1
  tick(w,{prey:boss.id,attack:true})
  assert.equal(old.bolts[0].target,boss.id)
  const first=finish(prepare(w,true,rows))
  tick(w)
  const deadline=first.clock+600
  assert.deepEqual([boss.hp,boss.spawn,h.kills,h.renown,h.mastery],[0,deadline,1,2,1])
  const second=finish(prepare(w,true,rows))
  while(second.clock<deadline-1)tick(w)
  assert.deepEqual([boss.hp,boss.spawn],[0,deadline])
  tick(w)
  assert.deepEqual([boss.x,boss.y,boss.hp,boss.spawn],[22,5,180,0])
  assert.deepEqual([h.kills,h.renown,h.mastery],[1,2,1])
  assert.equal(second.beasts[16],boss)
  check(w,second)
})
test('rebuild never erases an existing projectile interceptor or invalidates effect owners',()=>{
  for(const change of [
    r=>{
      Object.assign(r.beasts[0],{x:21,y:5})
      r.bolts.push({target:16,owner:1,origin:{x:20,y:5},path:[{x:21,y:5},{x:22,y:5}]})
    },
    r=>{r.beasts[16].source=99},
    r=>{r.beasts[16].assist={id:99,until:1}},
    r=>{r.bolts.push({target:16,owner:99,origin:{x:21,y:5},path:[{x:22,y:5}]})}
  ]){
    const w=world()
    change(w.regions[0])
    unchanged(w,()=>finish(prepare(w,true)))
  }
})
test('unavailable lair of a pending boss aborts a rebuild and can be retried',()=>{
  const w=world(),rows=w.regions[0].terrain,old=finish(prepare(w,false))
  const boss=old.beasts[16]
  Object.assign(boss,{x:23,y:5,hp:0,spawn:15})
  const draft=prepare(w,true,rows,(x,y)=>x===22&&y===5?undefined:rows[y][x])
  while(!draft.slice()){}
  unchanged(w,()=>draft.commit(),/unavailable terrain/)
  assert.equal(draft.status,'Generation failed')
  const r=finish(prepare(w,true,rows))
  assert.equal(r.beasts[16],boss)
  assert.equal(boss.spawn,15)
})
