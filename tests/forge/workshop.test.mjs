import test from 'node:test'
import assert from 'node:assert/strict'
import {harness} from '../ui-harness.mjs'
import {createWorld} from '../../src/engine.ts'
import {paidSlots,slots} from '../../src/storage.ts'
import {legacy} from './compare.mjs'
function open(rank,width=390,mode=''){
  const w=createWorld(1,'Rowan',0,0),h=w.heroes[0]
  h.reinforcement=rank;h.ore=5
  if(mode==='away')h.x+=2
  const source=JSON.stringify({world:JSON.stringify(legacy(w)),rev:1})
  const m=new Map([[paidSlots[0],source],['wob.pet.1',mode]])
  const ui=harness(m,width)
  ui.click('resume')
  assert.match(ui.el('notice').textContent,/strength and supplies are unchanged/)
  ui.key('j')
  assert.equal(m.get(paidSlots[0]),source)
  return ui
}
test('Journal binds rank and hero, discloses cost, reloads a single purchase and explains limits',()=>{
  for(const width of [390,1366]){
    const ui=open(1,width),panel=()=>ui.el('modal').innerHTML
    for(const s of ['5 → 2 remaining','Field bonus +2 → +4','Arena bonus +1 → +2','Rowan · Strengthen to 2/3 for 3 ore'])assert(panel().includes(s),s)
    ui.click('do-forge:1')
    ui.click('do-forge:1')
    assert.match(panel(),/Need 1 more ore/)
    assert.match(panel(),/do-forge:2"[^>]* disabled/)
    assert(slots.some(k=>ui.memory.has(k)))
    const copy=harness(ui.memory,width)
    copy.click('resume');copy.key('k')
    assert.match(copy.el('modal').innerHTML,/Reinforcement · 2\/3/)
    const h=copy.snapshot().heroes[0]
    assert.deepEqual([h.ore,h.reinforcement],[2,2])
    assert.doesNotMatch(open(3,width).el('modal').innerHTML,/do-forge:/)
    assert.match(open(0,width,'away').el('modal').innerHTML,/Return to your home camp/)
  }
})
test('Blade, follower and broken local appearance data leave the complete fight unchanged',()=>{
  const outcomes=['','{}','broken','{"id":"Moon moth"}'].map((pet,i)=>{
    const ui=open(1,860,pet)
    if(i%2){
      ui.click('steel')
      assert.match(ui.el('modal').innerHTML,/Show blade/)
    }
    ui.click('close')
    ui.key(' ');ui.key('d');ui.advance(15);ui.release('d');ui.advance(600)
    return ui.snapshot()
  })
  for(const row of outcomes)assert.deepEqual(row,outcomes[0])
})
