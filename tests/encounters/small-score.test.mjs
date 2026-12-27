import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {summary,evaluate} from './score.mjs'

test('A recorded warning fails the gate even in old rows that continued walking',()=>{
  const row={complete:true,home:700,start:0,entered:11,falls:0,gap:70,
    out:{first:20},full:{first:20,episodes:[20,45,80]},ids:[],actors:{},species:[]}
  const input=Array(24).fill(row),a=summary(input)
  const b=summary([{...row,pause:{tick:385}},...input.slice(1)])
  assert.deepEqual([b.complete,b.interrupted,b.uninterrupted],[24,1,23])
  assert.deepEqual(evaluate('small',a,b).issues,['walk paused'])
})

for(const [name,ROOT,policy] of [['RC1',process.env.WOB_RC1,'legacy'],['G.2.3',process.env.WOB_G23,'encounters']]){
  if(ROOT)test(name+' survey stops before any implicit retry',()=>{
    const rows=execFileSync(process.execPath,['tests/encounters/survey.mjs',policy,'small','1006,1007'],
      {encoding:'utf8',env:{...process.env,ROOT,PLAIN:'1'}}).trim().split('\n').map(JSON.parse)
    assert.deepEqual(rows.map(r=>[r.seed,r.pause.tick,r.pause.x,r.pause.y]),[[1006,449,55,94],[1007,385,91,94]])
    for(const r of rows){
      assert(!r.complete&&!r.home&&!r.falls)
      assert.equal(r.arrival,345)
      assert.equal(r.entered+r.full.n-1,r.pause.tick)
      assert.equal(r.gap,12000)
    }
    assert.equal(summary(rows).uninterrupted,0)
  })
}
