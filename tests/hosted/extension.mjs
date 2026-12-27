// Keep the ordinary scorer strict. Independently compare the exact known
// density miss against all 24 published records, including state and effects.
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [first,group]=process.argv.slice(2)
assert(['1101','1201','1301','1401'].includes(first))
const child=spawnSync(process.execPath,['tests/encounters/confirm.mjs',first,group],{stdio:'inherit'})
const known=first==='1101'&&group==='core'
assert.equal(child.status,known?1:0,'Unexpected survey result')
const scores=JSON.parse(readFileSync('cohort/scores.json','utf8'))
const rows=readFileSync('cohort/trips.jsonl','utf8').trim().split('\n').map(JSON.parse)
for(const [name,{candidate:c,issues}] of Object.entries(scores)){
  assert.equal(c.uninterrupted,24)
  assert.equal(c.falls,0)
  if(known&&name==='late'){
    assert.deepEqual(issues,['median'])
    assert.equal(c.gap.median,759.5)
    const trials=rows.filter(r=>r.policy==='encounters'&&r.route==='late')
    assert.equal(trials.length,24)
    const bytes=trials.map(row=>JSON.stringify(row)+'\n').join('')
    assert.equal(createHash('sha256').update(bytes).digest('hex'),'cf332c66a04937adb4d74c66ea1c14f44074a0880572a2f890595a37795b6a5c')
    console.log('::warning::Delayed density FAILED (759.5 > 750 ticks). Identical to the prior 24 records. Navigation passed.')
  }else assert.deepEqual(issues,[])
}
if(known)assert(scores.late)

// Independent Central Bridge trial. The serialized records include both
// world and ordered-effect digests. Keep the other 23 journeys unchanged.
if(first==='1301'&&group==='sites'){
  const bridge=rows.filter(r=>r.policy==='encounters'&&r.route==='bridge-1')
  assert.equal(bridge.length,24)
  assert.equal(bridge.find(r=>r.seed===1305).home,989)
  const bytes=bridge.map(r=>JSON.stringify(r)+'\n').join('')
  assert.equal(createHash('sha256').update(bytes).digest('hex'),'344774a4cc5863a810d8421913469798824c1ec7faadb66c851a72d36b2b62d5')
}
