// Validate the three long-run CLI outputs separately from per-push smoke tests.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const rows=process.argv.slice(2).flatMap(f=>readFileSync(f,'utf8').trim().split('\n').map(JSON.parse))
const median=v=>{v.sort((a,b)=>a-b);return (v[1]+v[2])/2}
const npc=rows.filter(r=>r.mode==='matrix')
assert.equal(npc.length,156)
for(const [role,control] of [['Hunter',52],['Warden',49],['Explorer',52]]){
  const group=npc.filter(r=>r.persona===role)
  assert.equal(new Set(group.map(r=>r.seed)).size,52)
  const count=k=>group.filter(r=>r[k]).length
  console.log(role,{arrivals:count('arrived'),returns:count('returned'),crossings:count('crossed'),falls:count('falls'),retreats:count('reason')})
  assert(count('returned')>=50&&count('arrived')>=control-5)
}
const arden=rows.filter(r=>r.mode==='standard')
assert.equal(arden.length,24)
console.log('Standard Arden',arden.filter(r=>r.returned).length)
const hunts=[]
for(const policy of ['legacy','encounters']){
  const seats=rows.filter(r=>r.policy===policy&&r.guest!==undefined)
  assert.equal(new Set(seats.map(r=>[r.guest,r.race,r.affinity].join('/'))).size,16)
  assert(seats.every(r=>r.home&&r.arrival&&!r.falls))
  for(const kind of ['vale-gate','elm-camp','ash-camp','loop','hunt']){
    const runs=rows.filter(r=>r.kind===kind&&r.policy===policy)
    assert.equal(new Set(runs.map(r=>r.seed)).size,4)
    const kills=runs.map(r=>r.actors[1]?.kills??0)
    console.log(policy,kind,kills,'median XP',median(runs.map(r=>r.actors[1]?.xp??0)))
    if(kind==='hunt')hunts.push(median(kills))
    else if(kind!=='loop'&&policy==='encounters')assert.equal(Math.max(...kills),0)
  }
}
if(hunts[1]>hunts[0]*1.25)console.warn('Review intentional hunting gains',hunts)
