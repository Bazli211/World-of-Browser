import {legacy as asOld,historical} from '../forge/compare.mjs'
import assert from 'node:assert/strict'
// Compare reader-backed ticks with the independently pinned RC2 authored engine.
import {old} from '../terrain/reference.mjs'
import {tick as draft} from '../../src/engine.ts'
import {convertRanks} from '../../src/reinforcement.ts'
function baseline(world,...cmd){
  const raw=asOld(world),effects=old.tick(raw,...cmd)
  convertRanks(raw)
  Object.assign(world,raw)
  return effects
}
import {decode} from '../../src/storage.ts'
import {reader} from '../../src/regions.ts'
const variant='C1.1'
import {actions,start,fixture,cache,modes,scenarios} from '../../tools/f05c/fixture.mjs'
import {expanded} from '../../tests/world-chain.mjs'
const json=JSON.stringify
const result={variant,traces:[],boundaries:[],retries:0,interruptions:0}
function equalState(a,b,tag){
  assert.ok(json(a)===json(b),tag)
}
for(const name of scenarios)for(const [i,mode] of modes.entries()){
  const seed=[7,10,21,42][i]
  let a=start(seed,name),b=structuredClone(a)
  cache(b,mode)
  const trace={name,mode,seed,ticks:0,effects:0,reloads:0}
  for(let t=0;t<1200;t++){
    const cmd=actions(a,name)
    const expected=baseline(a,...cmd),actual=draft(b,...cmd)
    assert.deepEqual(actual,expected)
    equalState(a,b,name+' '+mode+' tick '+b.tick)
    structuredClone(actual)
    trace.ticks++;trace.effects+=actual.length
    if(t%100===99){
      // The wire representation alone can hide an escaped proxy.
      structuredClone(b)
      b=decode(json(b));cache(b,mode);trace.reloads++
      equalState(a,b,'reload')
    }
  }
  result.traces.push(trace)
}

function boundary(w,name,row){
  const before=json(w),cmd=actions(w,name)
  const a=decode(before)
  const expected=baseline(a,...cmd)
  const check=decode(before)
  let reads=0
  const seen=new Set()
  for(const r of check.regions)r[reader]=(x,y)=>{reads++;seen.add(r.id);return r.terrain[y][x]}
  assert.deepEqual(draft(check,...cmd),expected)
  equalState(a,check,'day change')
  row.days++
  if(reads>0)row.withReads++
  if(seen.size>1)row.multiRegion++
  if(reads)for(const [k,stop] of [[0,1],[1,Math.ceil(reads/2)],[2,reads]]){
    const trial=decode(before),refs=[trial.heroes[0],trial.regions[0],trial.civ]
    let n=0
    for(const r of trial.regions)r[reader]=(x,y)=>{
      if(++n===stop){
        assert.ok(json(trial)===before,'observed a partial tick')
        if(k===2)throw Error('offline test')
        return k===1?'!':undefined
      }
      return r.terrain[y][x]
    }
    assert.throws(()=>draft(trial,...cmd),/unavailable terrain|offline test/)
    result.interruptions++
    assert.equal(n,stop)
    assert.ok(json(trial)===before)
    const restored=decode(json(trial));cache(restored,'cold')
    for(const t of [trial,restored]){
      assert.deepEqual(draft(t,...cmd),expected)
      equalState(a,t,'retry')
      structuredClone(t)
      result.retries++
    }
    assert.ok(trial.heroes[0]===refs[0]&&trial.regions[0]===refs[1]&&trial.civ===refs[2])
  }
  assert.deepEqual(baseline(w,...cmd),expected)
  equalState(w,a,'direct day change')
}
for(const [seed,branches,name] of [[21,true,'four'],[10,false,'four'],[42,true,'twoSeats']]){
  const w=name==='four'?expanded(seed,branches):fixture(seed,name)
  const row={seed,branches,name,days:0,withReads:0,multiRegion:0}
  for(let d=1;d<=16;d++){
    while(w.tick<600*d-1)baseline(w,...actions(w,name))
    boundary(w,name,row)
  }
  result.boundaries.push(row)
}
for(const [key,n] of Object.entries({ticks:14400,effects:8804,reloads:144}))
  assert.equal(result.traces.reduce((s,t)=>s+t[key],0),n)
assert.deepEqual([result.interruptions,result.retries],[141,282])
console.log(JSON.stringify(result,null,2))
