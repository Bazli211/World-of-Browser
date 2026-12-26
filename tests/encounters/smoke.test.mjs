import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {journey,create} from './survey.mjs'
import {summary,evaluate} from './score.mjs'
const reference=readFileSync(new URL('default.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse)
test('RC1 solo and host, including the clear-line and proximity counterexample',()=>{
  create(1,256,'legacy',true)
  for(const seed of [1,2,7,24]){
    const a=reference[seed-1],r=journey(seed,'default')
    assert.deepEqual([r.entered,r.arrival,r.home,r.falls,r.firstNear,r.near.gap,r.full.first,r.gap,r.full.episodes.length,r.actors[1]?.kills??0],
      [a.entered,a.arrival,a.home,a.falls,a.first,a.longest,a.firstLine,a.longestLineGap,a.episodes,a.kills])
    if(seed===1){
      const plain=JSON.parse(execFileSync(process.execPath,['tests/encounters/survey.mjs','legacy','default','1'],{env:{...process.env,PLAIN:'1'}}))
      for(const k of ['digest','rng','fx'])assert.equal(r[k],plain[k])
      assert.equal(r.actors[1].mastery,2)
    }
  }
})
test('An incomplete trip stays in the denominator with its full penalty',()=>{
  const lost={complete:false,falls:0,gap:12000,full:{first:null,episodes:[]},out:{first:null},ids:[],actors:{},species:[],seed:1}
  const a=summary(Array(24).fill(lost))
  assert.equal(a.gap.median,12000)
  assert.equal(a.empty,24)
  assert(evaluate('default',a,a).issues.includes('completion'))
})
