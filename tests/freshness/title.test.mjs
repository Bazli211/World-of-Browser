import {test} from 'node:test'
import assert from 'node:assert/strict'
import {paid,packet} from '../integrity/examples.mjs'
import {slots} from '../../src/storage.ts'
import {harness} from '../ui-harness.mjs'
const a=await paid('.',2),b=await paid('.')
const pair=()=>new Map([[slots[0],packet(1,a)],[slots[1],packet(2,b)]])
test('A changed preview asks again. Both selections are read-only until confirmed',()=>{
  const m=pair(),t=harness(m)
  m.set(slots[0],packet(3,a))
  const before=new Map(m)
  t.click('resume')
  assert.match(t.el('panel').innerHTML,/changed.*Reinforcement 2\/3.*5 ore/s)
  t.events['window:blur']()
  assert.deepEqual(m,before)
  t.click('resume')
  assert.equal(JSON.parse(m.get(slots[1])).rev,4)
})
test('Unreadable slots can be rechecked and never authorize an automatic write',async()=>{
  for(const count of [1,2]){
    const m=pair(),read=m.get.bind(m),before=new Map(m)
    m.get=k=>{if(slots.slice(-count).includes(k))throw Error('read');return read(k)}
    const t=harness(m)
    t.click('check')
    assert.match(t.el('panel').innerHTML,/newer copy may exist/)
    assert.doesNotMatch(t.el('panel').innerHTML,/data-act="resume"/)
    if(count===1){
      t.click('copy')
      assert.equal(await t.downloads[0].text(),a)
      t.click('offline')
    }
    m.get=read
    if(count===2){
      t.click('check')
      assert.match(t.el('panel').innerHTML,/Reinforcement 3\/3/)
    }
    t.advance(55);t.events['window:blur']()
    assert.deepEqual(new Map(m),before)
  }
})
test('Conflicting revisions offer both exact exports. Future versions stay visible beside an older copy',async()=>{
  for(const version of [true,false]){
    const m=pair()
    m.set(slots[0],packet(2,version?a.replace('"v":4','"v":5'):a))
    const before=new Map(m),t=harness(m)
    assert.match(t.el('panel').innerHTML,version?/Keep the originals/:/share a revision/)
    t.click('copy')
    if(!version)t.click('other')
    assert.deepEqual(await Promise.all(t.downloads.map(b=>b.text())),version?[b]:[a,b])
    assert.deepEqual(m,before)
  }
})
test('If both reads fail on Continue the last preview remains exportable but has no write authority',async()=>{
  const m=pair(),read=m.get.bind(m),before=new Map(m),t=harness(m)
  m.get=()=>{throw Error('blocked')}
  t.click('resume')
  assert.doesNotMatch(t.el('panel').innerHTML,/data-act="resume"/)
  t.click('copy')
  assert.equal(await t.downloads[0].text(),b)
  t.click('offline')
  m.get=read
  t.advance(52);t.events['window:pagehide']()
  assert.deepEqual(new Map(m),before)
})
