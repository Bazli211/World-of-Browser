import test from 'node:test'
import assert from 'node:assert/strict'
import {basin} from '../navigation/fixtures.mjs'
import {landscape} from '../../src/landscape.ts'
import {island,defeat} from '../navigation/island.mjs'
import {tick,trial} from '../../src/engine.ts'
import {validateGenerated} from '../../src/persistence/validate.ts'
import {validateSimulation} from '../../src/persistence/simulation.ts'
import {arrive} from '../../src/exploration.ts'

function validate(w){
  validateGenerated(w)
  validateSimulation(w)
}
function reject(w,what,change){
  const original={...what}
  Object.assign(what,change)
  const before=JSON.stringify(w)
  assert.throws(()=>validate(w),JSON.stringify(change))
  assert.equal(JSON.stringify(w),before)
  for(const k in change)if(!Object.hasOwn(original,k))delete what[k]
  Object.assign(what,original)
}
function sample(){
  return basin(21,{p:landscape(21,128,128),quiet:false})
}

test('E4 a pending projectile refers to the original slot even when its intended victim moves',()=>{
  const {w,r}=sample(),hero=w.heroes.find(h=>h.mode==='active')
  Object.assign(hero,{x:14,y:8,regionId:r.id})
  arrive(w,hero)
  const beast=r.beasts[0]
  Object.assign(beast,{x:19,y:8})
  tick(w,{prey:0,attack:true})
  const bolt=r.bolts.find(b=>b.owner===hero.id)
  assert.equal(bolt.path.length,4)
  beast.x=18
  validate(w)
  reject(w,r,{bolts:[bolt,structuredClone(bolt)]})
  reject(w,bolt,{owner:0})
  reject(w,bolt,{target:r.beasts.length})
  reject(w,bolt,{path:[...bolt.path].reverse()})
  reject(w,bolt,{path:[bolt.path[0],bolt.path.at(-1)]})
  reject(w,bolt,{path:[]})
  const patch={x:14,y:8,owner:hero.id,end:r.clock+35}
  r.patches.push(patch)
  validate(w)
  reject(w,patch,{end:r.clock+36})
  reject(w,patch,{end:r.clock})
  reject(w,r,{patches:[patch,patch]})
})

test('E4 genuine death, overdue boss deadline and active slot bounds',()=>{
  const s=island(),{w,r,boss}=s
  for(const h of w.heroes.slice(1))h.mode='auto'
  for(const a of w.regions)for(const b of a.beasts)if(!b.boss)b.spawn=34
  defeat(s)
  validate(w)
  reject(w,boss,{spawn:r.clock+601})
  reject(w,boss,{hp:1})
  reject(w,boss,{boss:'wob.fake:impostor'})
  reject(w,r.beasts[0],{spawn:r.clock+35})
  reject(w,r.beasts[0],{move:r.clock+61})
  reject(w,r.beasts[0],{strike:r.clock+12})
  reject(w,r.beasts[0],{burned:r.clock+1,source:0})
  boss.spawn=1
  validate(w)
  Object.assign(boss,{hp:180,spawn:0})
  const q=r.beasts[0]
  Object.assign(q,{hp:20,spawn:0})
  reject(w,q,{x:boss.x,y:boss.y})
  reject(w,w.heroes[0],{trial:w.tick+901})
  reject(w,w.heroes[0],{cooldown:w.tick+7})
  reject(w,r,{rng:4294967296})
  reject(w,r,{clock:w.tick+1})
})

test('E4 active arena, subsequent title history and complete event ordering',()=>{
  const {w}=sample(),a=w.heroes[0],b=w.heroes[1]
  for(const h of [a,b])Object.assign(h,{level:3,points:2,faction:0})
  assert.ok(trial(w,a))
  assert.ok(trial(w,b))
  validate(w)
  tick(w,{},new Map([[a.id,{attack:true}],[b.id,{attack:true}]]))
  const d=w.duels[0]
  assert.equal(d.shots.length,2)
  validate(w)
  reject(w,d,{age:w.tick+1})
  reject(w,d.shots[0],{path:[{x:3,y:3},{x:8,y:8}]})
  reject(w,d.fighters[0],{pulse:d.age+36})
  while(w.duels.length&&w.tick<250)tick(w)
  assert.equal(w.duels.length,0)
  validate(w)
  assert.ok(a.life.battles.length)
  reject(w,a.life,{battles:[...a.life.battles,...a.life.battles]})
  reject(w,w.civ,{log:[...w.civ.log,w.civ.log.at(-1)]})
  reject(w,w.civ,{log:[]})
})
