import {test} from 'node:test'
import assert from 'node:assert/strict'
import {open,basis,advance} from './lab.mjs'
import {order,visible,decide} from './player.mjs'
const first=basis(5,'1234','',0)
for(const delay of [1,2])for(const role of [0,1]){
 test('Input remains bound to sighting · delay '+delay+' · role '+role,()=>{
  const s=open(first,0,0,role,[5,4,9,4]),q=[]
  const before=visible(s,s.pair[0])
  const original=decide(before,'R')
  assert.equal(original.aim.dir,role?3:1)
  const out=order(s,'RR',delay,q)
  assert.equal(out.size,2)
  if(delay===1)assert.deepEqual(out.get(1),original)
  else {
    assert.deepEqual(out.get(1),{})
    advance(s,out)
    s.q.y++
    const again=order(s,'RR',delay,q)
    assert.deepEqual(again.get(1),original)
    assert.notDeepEqual(decide(visible(s,s.pair[0]),'R'),original)
  }
 })
}
test('Controller input contains neither hidden timers nor projectile tails',()=>{
 const s=open(first),[h,e]=s.pair
 s.d.shots=[{side:1,path:[{x:7,y:4},{x:7,y:5}]}]
 const view=visible(s,h)
 e.soul.channel=0;e.soul.shared=21
 s.d.shots[0].path[1].x=5
 assert.deepEqual(view,visible(s,h))
 assert.deepEqual(view.dots,[{x:7,y:4}])
 assert(!('soul' in view.z.fighters[1]))
})
