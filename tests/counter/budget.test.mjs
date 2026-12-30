import test from 'node:test'
import assert from 'node:assert/strict'
import {project} from './budget.mjs'
import {basis,open,advance} from './lab.mjs'
import {options,choice,debit,replenish} from '../../src/runes.ts'
test('Channel decisions through shared and group readiness, no speculative credit',()=>{
 for(const build of ['1234','123p']){
  const base=basis(5,build,'',0)
  for(const v of [0,19,20,24,25,29,30,39,40,44,45,100])for(const delta of [-1,0,1])for(const origin of [0,1])for(const n of options(base[origin]).slice(0,4)){
    const h=structuredClone(base[origin]),t=100
    Object.assign(h.soul,{channel:v,regen:v===100?0:t+2,[n.group]:t+delta})
    const a=n.parent?{slot:h.build.slots.indexOf(n.id),expected:n.id}:{burst:true}
    const ok=choice(h,a,t)
    assert.equal(!!ok,delta<=0&&v>=n.cost)
    for(const selected of ok?[n,null]:[null]){
      const trial=structuredClone(h)
      if(selected)debit(trial,selected,t)
      for(let j=1;j<=8;j++){
        replenish(trial,t+j)
        assert.equal(project(h.soul,selected,t,j),trial.soul.channel)
      }
    }
  }
 }
})
test('An early ground investment defers the next form',()=>{
 const h=basis(5,'1234','',0,'Explorer',40)[1],ash=options(h)[3]
 assert.deepEqual([8,19,20,29,30].map(t=>project(h.soul,ash,0,t)),[15,19,21,23,25])
})
test('Projected aim cannot spend on the wrong row or grant free late impact',()=>{
 const base=basis(5,'1234','',0)
 for(const t of [238,239])for(const x of [4,14])for(const hp of [8,90]){
  const s=open(base,0,0,0,[1,4,x,4]);s.d.age=t;s.p.hp=hp
  advance(s,new Map([[1,{slot:0,expected:options(s.pair[0])[1].id,aim:{dir:1}}],[4,{}]]))
  assert.equal(s.pair[0].soul.channel,80)
  assert.equal(s.q.hp,s.q.cap)
 }
})
