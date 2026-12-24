import test from 'node:test'
import assert from 'node:assert/strict'
import {tick} from '../../src/engine.ts'
import {crossings,eastSite} from './crossings.mjs'
import {ground} from '../../src/regions.ts'
import {basin} from './fixtures.mjs'

// No assigned objective, route, post-retirement commands or suppressed actors.
test('D4 autonomous discovery with the player idle in 52 fresh worlds',()=>{
  const completed=new Map(),results=[]
  for(let seed=1;seed<=52;seed++){
    const {w,r,p}=basin(seed,{quiet:false})
    assert.equal(ground(r).objective,undefined)
    const party=w.heroes.slice(0,3)
    const tracks=party.map(()=>crossings(p))
    const records=party.map(h=>({seed,persona:h.persona,entered:0,site:'',why:'',arrived:0,returned:0,falls:0,initialFalls:0,bridgeVisited:0,crossed:0,exploredEast:0,stalled:0,x:0,y:0,lastMove:0}))
    for(let i=0;i<10000;i++){
      if(seed>=25&&seed<=40&&w.tick%137===0)ground(r).router.evict()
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
          const track=tracks[j]
          track.observe(h,w.tick)
          row.bridgeVisited=track.contact
          row.crossed||=track.events.find(e=>e.east)?.tick??0
        }else if(w.tick-row.lastMove>24)row.stalled++
        if(h.trip?.reason)row.reason=h.trip.reason
        const s=h.trip?.survey
        if(s?.site&&!row.site){
          row.site=s.site;row.why=s.why
          assert.ok(h.notes.known.includes(s.site))
          assert.ok(Math.abs(h.x-h.trip.target.x)+Math.abs(h.y-h.trip.target.y)<=21)
        }
        if(!row.arrived&&h.trip?.arrived&&s?.site===row.site){
          row.arrived=w.tick
          if(row.crossed&&eastSite(p,h.trip.target))row.exploredEast=w.tick
        }
      }
      if(records.every(a=>a.returned))break
    }
    for(const row of records){
      if(row.arrived&&row.returned&&row.site&&!row.falls)completed.set(row.persona,(completed.get(row.persona)||0)+1)
      console.log('D4 trip',JSON.stringify(row))
      results.push(row)
    }
  }
  assert.equal(results.length,156)
  console.log('D4 complete',JSON.stringify(Object.fromEntries(completed)))
  assert.ok(results.every(r=>r.returned&&!r.falls))
  const counts={}
  for(const name of ['Explorer','Hunter','Warden']){
    const rows=results.filter(r=>r.persona===name)
    counts[name]=['bridgeVisited','crossed','exploredEast','arrived','returned'].map(k=>rows.filter(r=>r[k]).length)
  }
  console.log('D.1-D visits, crossings, eastern sites, discoveries, returns',JSON.stringify(counts))
  assert.deepEqual(counts,{Explorer:[52,52,52,52,52],Hunter:[0,0,0,52,52],Warden:[9,0,0,49,52]})
  assert.deepEqual(results.filter(r=>r.persona==='Warden'&&r.bridgeVisited&&r.arrived).map(r=>r.seed),
    [11,15,21,28,34,40,43,45,46])
  assert.deepEqual(results.filter(r=>r.reason==='retreat').map(r=>r.seed),[2,37,44])
})
