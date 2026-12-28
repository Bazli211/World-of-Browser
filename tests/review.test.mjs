import {legacy as asOld,historical} from './forge/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {expanded,simulate} from './world-chain.mjs'
import {createWorld,install,player,region,tick} from '../src/engine.ts'
import {bundled,VALE} from '../src/regions.ts'
import {save,load,slots,decode} from '../src/storage.ts'
import legacy from './fixtures/vale-v1.json' with {type:'json'}
const fresh=()=>createWorld(2026,'Sora',0,0)
const restore=w=>decode(JSON.stringify(w))
for(const branching of [false,true])test('autonomous exploration covers all eight regions across reloads on a '+(branching?'branching map':'chain'),()=>{
  const {w,actors,restores}=simulate(expanded(2026,branching),12000,100)
  assert.equal(restores,120)
  for(const a of actors){
    assert.equal(a.regions,8)
    assert.ok(a.kills>0)
  }
  for(const h of w.heroes.slice(0,3)){
    assert.equal(h.exploration.recent.length,8)
    assert.equal(h.exploration.stays.length,8)
  }
  assert.deepEqual(player(w).exploration.recent,[VALE])
})
test('a far target survives a mid-route reload and cannot refer to a missing map',()=>{
  const w=expanded()
  for(let i=0;i<180;i++)tick(w)
  const h=w.heroes[0]
  assert.equal(h.journey,bundled.region.id)
  assert.notEqual(h.exploration.target,h.journey)
  const copy=restore(w)
  for(let i=0;i<300;i++){tick(w);tick(copy)}
  assert.deepEqual(w,copy)
  for(const change of [m=>m.target='missing',m=>m.recent.push(m.recent[0]),m=>m.stays[0].at=w.tick+1]){
    const invalid=structuredClone(w)
    change(invalid.heroes[0].exploration)
    assert.throws(()=>restore(invalid))
  }
})
test('v0.2 saves with no discovery record resume abroad and preserve a pending route',()=>{
  const w=fresh()
  install(w,bundled)
  for(let i=0;i<30;i++)tick(w,{travel:bundled.region.id})
  w.heroes=asOld(w).heroes;w.v=2;delete w.civ
  for(const h of w.heroes)delete h.exploration
  w.heroes[1].journey=bundled.region.id
  const v=restore(w)
  assert.deepEqual(player(v).exploration.recent,[VALE,bundled.region.id])
  assert.equal(v.heroes[1].exploration.target,bundled.region.id)
  assert.deepEqual(restore(v),v)
})
function isolate(grid,x,y){
  for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]){
    const row=[...grid.terrain[y+dy]]
    row[x+dx]='#'
    grid.terrain[y+dy]=row.join('')
  }
}
test('isolated camps and walkable islands fail before either save rotates and load recovers',()=>{
  const db=new Map(),store={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
  const w=fresh()
  save(store,w);tick(w);save(store,w)
  const before=new Map(db)
  for(const [x,y] of [[5,10],[29,10],[12,5]]){
    const bad=structuredClone(w)
    isolate(region(bad),x,y)
    assert.throws(()=>restore(bad),/Isolated/)
    assert.throws(()=>save(store,bad),/Isolated/)
    assert.deepEqual(db,before)
  }
  const bad=structuredClone(legacy)
  isolate(bad,5,10)
  assert.throws(()=>restore(bad),/Isolated/)
  db.set(slots[0],JSON.stringify({rev:3,world:JSON.stringify(bad)}))
  assert.deepEqual(load(store).w,w)
})
