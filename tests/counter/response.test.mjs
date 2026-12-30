import test from 'node:test'
import assert from 'node:assert/strict'
import {start} from '../runes/world.mjs'
import {challenge,fight} from '../../src/arena.ts'
import {trialWarning,footwork} from '../../src/runebot.ts'
import {options} from '../../src/runes.ts'

for(const race of [0,1])test('Trial response uses only public danger · '+race,()=>{
 const w=start(race,true,21,128,true,1-race),h=w.heroes[0],other=w.heroes[3]
 const d=challenge(h,other),[a,b]=d.fighters
 Object.assign(d,{residue:[],age:30});Object.assign(a,{x:7,y:4});b.x=9
 const c={owner:b.id,id:options(other)[1].id,origin:{x:9,y:4},aim:{dir:3},cells:[{x:8,y:4},{x:7,y:4}],due:31}
 other.soul.pending=c
 const warn=trialWarning(d,other)
 assert(warn.some(q=>q.x===6&&q.beyond))
 // Holding a useful launch line may be a trade. With the form locked and
 // the intended lane losing range, a lateral exit should beat the approach.
 h.soul.form=40
 const old={dx:race?-1:1},seen=()=>footwork(30,d,h,a,b,old,trialWarning(d,other))
 assert.deepEqual(footwork(30,d,h,a,b,old),{...old,dy:0})
 const answer=seen()
 assert.equal(Math.abs(answer.dy),1)
 other.soul.channel=0;other.soul.shared=500;other.build.slots.fill('')
 d.shots=[{side:0,path:[{x:6,y:4},{x:7,y:answer.dy+4}]}]
 assert.deepEqual(seen(),answer)
 h.soul.pending={};assert.deepEqual(seen(),{})
 h.soul.pending=null;a.move=31;assert.deepEqual(seen(),{})
})
for(const age of [30,31,32])test('Escape at '+age+' relative to impact at 31',()=>{
 const w=start(1,true,21,128,true,0),[h,e]=[w.heroes[0],w.heroes[3]]
 const d=challenge(h,e),[a,b]=d.fighters
 Object.assign(d,{residue:[],age:28});a.x=7;b.x=10
 while(d.age<32){
  w.tick=d.age+1
  fight(w,d,new Map([[h.id,d.age===28?{burst:true,aim:{dir:1}}:{}],[e.id,w.tick===age?{dy:1}:{}]]))
 }
 assert.equal(b.hp<b.cap,age===32)
})
