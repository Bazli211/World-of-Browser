import assert from 'node:assert/strict'
import test from 'node:test'
import original from './e1-control.json' with {type:'json'}
import {rotations} from './rotation.mjs'

test('E.2-A pinned E.1 reference reproduces 48 blocked saves',async()=>{
  const rows=await rotations(true)
  for(const row of rows){
    const control=original.controls[row.seed-1]
    assert.equal(row.before.bytes,row.schedule==='normal'?control.cleanBytes:control.deferredBytes)
    if(row.tick===203)assert.equal(row.sha256,control.digest203)
  }
  assert.equal(rows.filter(r=>r.tick===202).length,original.blocked)
})
