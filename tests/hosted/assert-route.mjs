// Usage: node ../out/assert-route.mjs ../out/one-g24.jsonl
// Only the six open, off-row tickets are the hard gate here.
// Preserve the occupied-target cases as separate observations.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const rows=readFileSync(process.argv[2],'utf8').trim().split('\n').map(JSON.parse)
let failed=0
for(const [seed,stamp,x] of [[1006,413,46],[1006,413,43],[1007,349,79]]){
 for(const y of [94,93,95]){
  const a=rows.filter(r=>r.seed===seed&&r.stamp===stamp&&r.goal.x===x&&r.goal.y===y)
  assert.equal(a.length,1)
  const r=a[0]
  console.log(seed,stamp,x,y,r.stop,r.end)
  if(r.stop!=='arrived')failed++
 }
}
console.log(failed,'of nine failed. All three same-row controls are listed above.')
process.exitCode=failed?1:0
