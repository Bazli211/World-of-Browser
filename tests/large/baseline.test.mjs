import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pair,direct,compare,checkLocal} from './oracle.mjs'
test('F0 frozen Classic and independent rejection controls',()=>{
  assert.equal(createHash('sha256').update(readFileSync('index.html')).digest('hex'),'fcf8e627dc56e8b901ae89dcbbe6017c33e25d61ec6bfc5377c84c7dad9c0524')
  const a=pair(),b=pair()
  a.heroes[0].xp++
  assert.throws(()=>compare(a,b,[],[]))
  a.heroes[0].xp--
  a.regions[0].clock++
  assert.throws(()=>compare(a,b,[],[]))
  assert.throws(()=>checkLocal(a,1,{h999:{}}),assert.AssertionError)
})
test('F0 distant Burst exists in reference region even when absent from lead return',()=>{
  for(const seed of [1,21,53]){
    const w=pair(seed,true),{lead,all}=direct(w,{},{burst:true})
    assert.equal(w.tick,51)
    assert.equal(w.heroes[3].burst,111)
    assert.equal(lead.filter(e=>e.kind==='burst'&&e.x===w.heroes[3].x&&e.y===w.heroes[3].y).length,0)
    assert.equal(all[1][1].filter(e=>e.kind==='burst'&&e.x===w.heroes[3].x&&e.y===w.heroes[3].y).length,1)
  }
})
