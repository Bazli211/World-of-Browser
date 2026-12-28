import test from 'node:test'
import assert from 'node:assert/strict'
import {compileBook,origins,soul,awaken,prefix} from '../../src/runes.ts'
import {command,switchHero,tick} from '../../src/engine.ts'
import {put,learn,cast} from '../../src/skills.ts'
import {start} from './world.mjs'
test('B | Every creation path assigns once from origin, no extra world draws',()=>{
 for(const size of [128,256,1000])for(const race of [0,1]){
   const w=start(race,true,21,size,true,race),ordinary=start(race,true,21,size,false)
   assert.equal(w.heroes[3].race,race)
   assert.deepEqual(w.regions.map(r=>r.rng),ordinary.regions.map(r=>r.rng))
   assert(ordinary.heroes.every(h=>!h.soul))
   assert.throws(()=>awaken(w))
   for(const h of w.heroes)assert.equal(soul(h).id,origins[h.race].id)
   const id=w.heroes[0].soul.id
   assert(switchHero(w,{name:'Sky',race:1-race,affinity:3},'auto'))
   assert.equal(soul(w.heroes.at(-1)).race,1-race)
   assert(switchHero(w,{id:1},'dormant'))
   assert.equal(soul(w.heroes[0]).id,id)
 }
})
test('B | No inherited bonus, foreign grant, or direct legacy learn on a strict actor',()=>{
 for(const race of [0,1]){
  const w=start(race),h=w.heroes[0]
  h.level=5;h.points=4
  const before=JSON.stringify(w)
  for(const cmd of ['attune-wob.moonrise:lunar','equip-wob.moonrise:gleam','learn:wob.base:wave','slot:0:wob.base:wave','learn:wob.wayfarer:tide','learn:wob.runes:foreign','equip-','attune-wob.base:air'])assert(!command(w,h,cmd))
  assert(!put(w,h,1,'a'));assert(!learn(w,h,'wob.base:wave'));assert(!cast(w,h,{id:'a'}))
  assert.equal(JSON.stringify(w),before)
  assert(command(w,h,'power'))
 }
})
test('B | Independent book fixture and commission at first two days',()=>{
 const extra={...origins[0],id:prefix+'test',name:'Test'}
 const book=compileBook([...origins,extra])
 assert(book(extra.id,0));assert(!book(extra.id,1))
 assert.throws(()=>compileBook([extra,extra]))
 const w=start()
 for(let i=0;i<1800;i++)tick(w)
 assert(w.heroes.length>4)
 for(const h of w.heroes)assert.equal(soul(h).race,h.race)
})
