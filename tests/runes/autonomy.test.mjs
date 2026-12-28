import test from 'node:test'
import assert from 'node:assert/strict'
import {start} from './world.mjs'
import {practice,consider} from '../../src/runebot.ts'
import {command,tick,switchHero} from '../../src/engine.ts'
import {camp} from '../../src/regions.ts'
import {choice,options} from '../../src/runes.ts'
for(const race of [0,1]){
 test('F | Equal planning turns, mirrored personal camps and actor '+race,()=>{
  for(const persona of ['Warden','Hunter','Explorer']){
   const w=start(race),h=w.heroes[0]
   Object.assign(h,{level:2,points:1,persona})
   const records=[]
   practice(w,h,command,(_,reason)=>records.push(reason))
   assert.equal(records.length,1)
   assert(options(h).some(n=>n.parent&&h.build.slots[0]===n.id))
   assert(!h.points)
   const r=w.regions[0]
   const p={x:6,y:10}
   const z={...r,beasts:[{x:7,y:10,id:1,hp:100}]}
   const a=consider(w,z,h,p,{attack:true})
   assert.equal(choice(h,a,w.tick).owner,h.soul.id)
   h.soul.channel=0
   assert(!choice(h,consider(w,z,h,p,{}),w.tick))
   for(const place of w.regions){
    h.regionId=place.id
    Object.assign(h,camp(place,1-race),{ore:3})
    assert(!command(w,h,'forge'))
    Object.assign(h,camp(place,race),{ore:2})
    assert(!command(w,h,'forge'))
   }
  }
  for(const place of [0,1,2])for(const own of [false,true]){
   const w=start(race),h=w.heroes[0],r=w.regions[place]
   assert(switchHero(w,{name:'Sky',race:0,affinity:0},'auto'))
   Object.assign(h,camp(r,own?race:1-race),{ore:12,regionId:r.id})
   do tick(w);while(!r.clock)
   assert.equal(h.reinforcement,+own)
   assert.equal(h.ore,own?9:12)
  }
 })
}
