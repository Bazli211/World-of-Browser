import test from 'node:test'
import assert from 'node:assert/strict'
import {command} from '../../src/engine.ts'
import {book,compileTree,options,choice,signature,replenish,debit,gain} from '../../src/runes.ts'
import {start} from './world.mjs'

for(const race of [0,1])test('C | All subsets, point ledgers, slot swaps and deadlines '+race,()=>{
 const w=start(race),h=w.heroes[0],nodes=options(h).slice(1)
 const baseline=structuredClone(h.build)
 for(let level=1;level<=5;level++)for(let mask=0;mask<16;mask++){
  h.build=structuredClone(baseline);h.level=level;h.points=level-1
  for(const [i,n] of nodes.entries())if(mask>>i&1){
    const before=h.points
    const ok=command(w,h,'learn:'+n.id)
    assert.equal(ok,before>0&&level>=n.level&&(i!==1||!!h.build.ranks[nodes[0].id]))
    assert.equal(h.points+Object.keys(h.build.ranks).length,level-1)
    if(ok){
      assert(!command(w,h,'learn:'+n.id))
      assert(!command(w,h,'slot:'+(i===3?0:3)+':'+n.id))
      assert(command(w,h,'slot:'+i+':'+n.id))
    }
  }
 }
 assert(!command(w,h,'learn:'+signature(h).id))
 assert(!command(w,h,'slot:0:'+signature(h).id))
 const a={slot:0,expected:nodes[0].id}
 assert(choice(h,a,0))
 assert(command(w,h,'slot:1:'+nodes[0].id));assert(!choice(h,a,0))
 const s=h.soul,n=signature(h)
 s.channel=19;assert(!choice(h,{burst:true},100))
 s.channel=20;assert(choice(h,{burst:true},100))
 debit(h,n,100);assert.equal(s.channel,0);assert.equal(s.form,124)
 for(let t=101;t<=109;t++)replenish(h,t)
 assert.equal(s.channel,0)
 replenish(h,110);assert.equal(s.channel,2)
 replenish(h,115);assert.equal(s.channel,4)
 s.channel=99;gain(h);assert.equal(s.regen,0)
 assert(!choice(h,{burst:true},123));assert(choice(h,{burst:true},124))
})
test('C | Strict trees fail closed',()=>{
 for(const patch of [{id:book[0].id},{parent:book[5].id},{parent:book[1].id},{op:'other'},{kind:'passive'},{cost:-1},{level:0},{owner:'x'},{range:5}]){
  const draft=structuredClone(book)
  Object.assign(draft[1],patch)
  assert.throws(()=>compileTree(draft))
 }
})
