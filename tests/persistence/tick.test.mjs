import assert from 'node:assert/strict'
import test from 'node:test'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {tick,trial} from '../../src/engine.ts'
import {arrive} from '../../src/exploration.ts'
import {assign} from '../../src/expeditions.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import {basin} from './world.mjs'
import {roundTrip} from './round-trip.mjs'
import {rewrite} from './mutate.mjs'

async function continueBoth(w,n){
  const b=await roundTrip(w)
  assert.equal(JSON.stringify(w),JSON.stringify(b))
  for(let i=0;i<n;i++){
    assert.deepEqual(tick(w),tick(b))
    assert.equal(JSON.stringify(w),JSON.stringify(b),'idle tick '+w.tick)
  }
}
test('E4 a separate process reproduces the next 800 ticks with only the export on stdin',async()=>{
  const {w}=basin(1)
  while(w.tick<200)tick(w)
  const promise=encode(w)
  const h=createHash('sha256')
  for(let i=0;i<800;i++)h.update(JSON.stringify([tick(w),w]))
  const input=await promise
  assert.equal(JSON.parse(input).manifest.tick,200)
  assert.equal(execFileSync(process.execPath,['tests/persistence/resume.mjs'],{input,encoding:'utf8'}),h.digest('hex'))
})

test('E4 save across a seam, then let an interceptor take a paid shot exactly once',async()=>{
  const {w,r}=basin(21)
  const h=w.heroes.at(-1)
  Object.assign(h,{regionId:r.id,x:30,y:8})
  arrive(w,h)
  const [target,other]=r.beasts
  Object.assign(target,{x:35,y:8,move:10,strike:10})
  tick(w,{prey:0,attack:true})
  assert.equal(r.bolts.length,1)
  assert.equal(r.bolts[0].path[0].x,32)
  Object.assign(other,{x:32,y:8,hp:1,move:10,strike:10})
  const raw=await encode(w),hp=target.hp
  for(const alter of [v=>v.regions[2].bolts[0].path.reverse(),v=>v.regions[2].bolts[0].owner=99,
    v=>v.regions[2].beasts.reverse(),v=>v.regions[2].clock++,v=>v.heroes[0].nextTrip=2000])
    await assert.rejects(decode(await rewrite(raw,alter)))
  await continueBoth(w,4)
  assert.deepEqual([h.kills,h.mastery,target.hp,r.bolts.length],[1,1,hp,0])
})

test('E4 day, mobilization, trial and settlement survive restart',async()=>{
  const {w,r}=basin(1)
  const [a,b]=w.heroes
  for(const h of [a,b])Object.assign(h,{level:3,points:2})
  trial(w,b)
  Object.assign(w.civ.members[0],{loyal:0,days:1})
  while(w.tick<599)tick(w)
  await continueBoth(w,1)
  assert.equal(w.civ.crises[0].id,a.id)
  await continueBoth(w,1)
  while(w.tick<1199)tick(w)
  await continueBoth(w,2)
  assert.equal(w.civ.crises[0].phase,'mobilize')
  while(w.tick<1799)tick(w)
  await continueBoth(w,1)
  assert.equal(w.civ.crises[0].phase,'trial')
  assert.equal(w.duels.length,1)
  await continueBoth(w,7)
  await continueBoth(w,233)
  assert.ok(w.civ.log.some(e=>['revolt','repel'].includes(e[1])))
  assert.equal(w.duels.length,0)
})

test('E4 an active challenge suspends independent trips on their original deadlines',async()=>{
  const {w,r}=basin(21)
  const [a,b]=w.heroes
  for(const [i,h] of [a,b].entries()){
    Object.assign(h,{regionId:r.id,x:28+i,y:8,level:3,points:2})
    arrive(w,h)
    assign(w,h,{x:12+i,y:8})
    assert.ok(trial(w,h))
  }
  await continueBoth(w,2)
  assert.equal(w.duels.length,1)
  assert.ok(a.trip&&b.trip)
  await continueBoth(w,240)
  assert.equal(w.duels.length,0)
  assert.equal(a.life.battles.length,1)
  assert.equal(b.life.battles.length,1)
})

test('E4 a travelling claimant turns back for crown duty on the scheduled regional turn',async()=>{
  const {w}=basin(1,1000,1000),[a,b]=w.heroes
  for(const h of [a,b])Object.assign(h,{level:3,points:2})
  trial(w,b)
  Object.assign(w.civ.members[0],{loyal:0,days:1})
  while(w.tick<602)tick(w)
  assert.equal(a.trip.phase,'out')
  await continueBoth(w,1)
  assert.equal(a.trip.reason,'crown duty')
  await continueBoth(w,4)
  assert.equal(a.trip.phase,'back')
})
