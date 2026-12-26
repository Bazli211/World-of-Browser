import {propose} from '../../src/encounters.ts'
import {prepareFrontier} from '../../src/frontier.ts'
import {landscape} from '../../src/landscape.ts'
import assert from 'node:assert/strict'
import {tick} from '../../src/engine.ts'
import {crossings,eastSite} from '../navigation/crossings.mjs'
import {ground} from '../../src/regions.ts'
import {basin} from '../navigation/fixtures.mjs'

// No assigned objective, route, post-retirement commands or suppressed actors.
const [, ,mode='matrix',start=1,last=52]=process.argv
function setup(seed){
  if(mode==='standard'){
    const d=prepareFrontier(seed,256,'Rowan',0,0)
    while(!d.stage.slice()){}
    const w=d.finish()
    return {w,r:w.regions[1],p:landscape(seed,256,256)}
  }
  const a=basin(seed,{quiet:false})
  if(mode==='matrix'){
    const result=propose(a.w,a.r,a.p,true)
    result.points.forEach((v,i)=>Object.assign(a.r.beasts[i],v))
  }else assert.equal(mode,'legacy')
  return a
}
for(let seed=Number(start);seed<=Number(last);seed++){
    const {w,r,p}=setup(seed)
    assert.equal(ground(r).objective,undefined)
    const party=mode==='standard'?[w.heroes[3]]:w.heroes.slice(0,3)
    const tracks=party.map(()=>crossings(p))
    const records=party.map(h=>({seed,persona:h.persona,entered:0,site:'',why:'',arrived:0,returned:0,falls:0,initialFalls:0,bridgeVisited:0,crossed:0,exploredEast:0,stalled:0,x:0,y:0,lastMove:0}))
    for(let i=0;i<10000;i++){
      if(seed>=25&&seed<=40&&w.tick%137===0)ground(r).router.evict()
      tick(w)
      for(const [j,h] of party.entries()){
        const row=records[j]
        if(row.returned)continue
        if(h.trip?.waiting)row.blocked=h.trip.waiting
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
      console.log(JSON.stringify({...row,mode}))
    }
  }
