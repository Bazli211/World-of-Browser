import test from 'node:test'
import assert from 'node:assert/strict'
import {tick} from '../../src/engine.ts'
import {ground,tile} from '../../src/regions.ts'
import {basin} from './fixtures.mjs'

// No assigned objective, route, post-retirement commands or suppressed actors.
test('D4 autonomous discovery with the player idle in 24 fresh worlds',()=>{
  const completed=new Map(),results=[]
  for(let seed=1;seed<=24;seed++){
    const {w,r}=basin(seed,{quiet:false})
    assert.equal(ground(r).objective,undefined)
    const party=w.heroes.slice(0,3)
    const records=party.map(h=>({seed,persona:h.persona,entered:0,site:'',why:'',arrived:0,returned:0,falls:0,initialFalls:0,crossed:0,stalled:0,x:0,y:0,lastMove:0}))
    for(let i=0;i<10000;i++){
      tick(w)
      for(const [j,h] of party.entries()){
        const row=records[j]
        if(row.returned)continue
        if(h.regionId!==r.id){
          if(row.entered)row.returned=w.tick
          continue
        }
        if(!row.entered){row.entered=w.tick;row.initialFalls=h.falls}
        row.falls=h.falls-row.initialFalls
        if(row.x!==h.x||row.y!==h.y){
          row.x=h.x;row.y=h.y;row.lastMove=w.tick
          if(tile(r,h)==='=')row.crossed||=w.tick
        }else if(w.tick-row.lastMove>24)row.stalled++
        if(h.trip?.reason)row.reason=h.trip.reason
        const s=h.trip?.survey
        if(s?.site&&!row.site){
          row.site=s.site;row.why=s.why
          assert.ok(h.notes.known.includes(s.site))
          assert.ok(Math.abs(h.x-h.trip.target.x)+Math.abs(h.y-h.trip.target.y)<=21)
        }
        if(h.trip?.arrived&&s?.site===row.site)row.arrived||=w.tick
      }
      if(records.every(a=>a.returned))break
    }
    for(const row of records){
      if(row.arrived&&row.returned&&row.site&&!row.falls)completed.set(row.persona,(completed.get(row.persona)||0)+1)
      console.log('D4 trip',JSON.stringify(row))
      results.push(row)
    }
  }
  assert.equal(results.length,72)
  console.log('D4 complete',JSON.stringify(Object.fromEntries(completed)))
  assert.ok(results.every(r=>r.returned&&!r.falls))
  assert.equal(results.filter(r=>r.persona==='Explorer'&&r.crossed&&r.arrived).length,24)
  for(const name of ['Explorer','Hunter','Warden'])assert.ok(completed.get(name)>=23,name)
})
