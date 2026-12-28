import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const rows=readFileSync(process.argv[2],'utf8').trim().split('\n').map(JSON.parse)
assert.deepEqual(rows.map(r=>r.seed),[301,304,307,310,313,316,319,322])
const buyers=rows.map(r=>r.actors[0])
assert.equal(rows.reduce((n,row)=>n+row.transactions.length,0),99)
assert(buyers.every(a=>a.firstFunds&&a.eligibleTurn===a.spent[0]))
assert.equal(buyers.filter(a=>a.rank===3).length,7)
assert.deepEqual(buyers[0].spent,[48170,48171,48172])
assert.equal(buyers[0].firstFunds,265)
assert.equal(buyers[2].ore,1337)
assert.equal(buyers[2].rank,2)
for(const row of rows)console.log('FORGE_CONTROL',row.seed,row.effects,JSON.stringify(row.actors[0]))
