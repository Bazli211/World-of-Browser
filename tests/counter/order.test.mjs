import {test} from 'node:test'
import assert from 'node:assert/strict'
import {basis,open,advance} from './lab.mjs'
const base=basis(3,'12','',0)
const right={dx:1},left={dx:-1}
for(const [name,gap,x,y,expected,lock] of [
 ['same square',2,right,left,[5,6]],['exchange',1,right,left,[4,5]],
 ['follow',1,left,left,[3,4]],['follow in reverse order',1,right,right,[4,6]],
 ['wait',2,{},{},[4,6]],['one lock',2,right,left,[4,5],1],['two locks',2,right,left,[4,6],2]
]){
 test(name,()=>{
  const s=open(base,0,0,0,[4,4,4+gap,4])
  for(let i=0;i<lock;i++)s.d.fighters[i].move=2
  advance(s,new Map([[1,x],[4,y]]))
  assert.deepEqual([s.p.x,s.q.x],expected)
 })
}
test('map edge and frost lock',()=>{
 const s=open(base,0,0,0,[0,4,4,4])
 s.d.residue.push({kind:'frost',x:0,y:4,end:7,seq:1,owner:4,touched:[]})
 advance(s,new Map([[1,left],[4,{}]]))
 advance(s,new Map([[1,right],[4,{}]]))
 assert.equal(s.p.x,0)
 advance(s,new Map([[1,right],[4,{}]]))
 assert.equal(s.p.x,1)
})
test('idle input never autoplays, even against a bot',()=>{
 for(const id of [1,4]){
  const s=open(base),p=id===1?s.p:s.q,x=p.x
  for(let i=0;i<8;i++)advance(s,new Map([[id,{}]]))
  assert.deepEqual([p.x,p.y,p.cast,s.w.heroes[id-1].soul.seq],[x,4,0,0])
 }
})
