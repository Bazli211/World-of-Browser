import test from 'node:test'
import assert from 'node:assert/strict'
import {old,reference,fresh,compare,storage} from './reference.mjs'
import {open,flood,nextStep,reader,bundled} from '../../src/regions.ts'
import * as engine from '../../src/engine.ts'
import {stagePack} from '../../src/storage.ts'
import moon from '../../content/packs/moonrise.json' with {type:'json'}
const before=await reference('regions')

test('B2 every Reedwater seam in both directions, including blocked endpoints',()=>{
  const r=fresh().regions[1]
  for(const [vertical,start,want] of [[false,31,45],[false,63,45],[true,31,67]]){
    let count=0
    for(let i=0;i<(vertical?r.width:r.height);i++){
      const xy=n=>vertical?{x:i,y:n}:{x:n,y:i}
      const a=xy(start),b=xy(start+1)
      if(open(r,a)&&open(r,b))count++
      for(const [p,q] of [[a,b],[b,a]]){
        const result=nextStep(r,p,q)
        assert.deepEqual(result,before.nextStep(r,p,q))
        assert.deepEqual(result,open(r,p)&&open(r,q)?q:undefined)
      }
    }
    assert.equal(count,want)
  }
})
test('B2 shortcut and flood use the same cells, preserve ties and stop at disconnected terrain',()=>{
  const point=(x,y)=>({x,y}),a=point(1,2),b=point(5,2)
  for(const path of ['straight','detour','disconnected']){
    const r={width:7,height:5,terrain:['#######','#.....#','#..#..#','#.....#','#######']}
    if(path==='straight')r.terrain[2]='#.....#'
    if(path==='disconnected')r.terrain[1]=r.terrain[3]='#######'
    const reads=[]
    const grid={width:7,height:5,get terrain(){assert.fail('bypassed reader')},
      [reader](x,y){reads.push([x,y]);return r.terrain[y][x]}}
    const expected=before.nextStep(r,a,b)
    assert.deepEqual(nextStep(grid,a,b),expected)
    assert.deepEqual(expected,path==='disconnected'?undefined:point(2,2))
    assert.deepEqual(flood(grid,a,b),before.flood(r,a,b))
    assert.deepEqual(flood(grid,a),before.flood(r,a))
    assert.ok(reads.length>4)
  }
  const r={width:7,height:5,terrain:['#######','#.....#','#..#..#','#.....#','#######']}
  assert.deepEqual(nextStep(r,point(2,2),b),point(2,3))
  for(const [width,height] of [[81,48],[80,49],[1000,1000]]){
    assert.throws(()=>flood({width,height,get terrain(){assert.fail('backing read')}},a),/queue/)
  }
})
test('B2 fixed Vale placements, random spawns, gate travel, lairs and respawn clocks match RC2',()=>{
  for(const seed of [1,2,3,42,999,4294967295]){
    function create(e,s){
      const w=e.createWorld(seed,'Arden',0,0)
      e.install(w,bundled)
      return s(w,moon)
    }
    const w=create(old,storage.stagePack),other=create(engine,stagePack)
    for(const state of [w,other]){
      for(const b of [state.regions[0].beasts[0],state.regions[0].beasts.at(-1)])Object.assign(b,{hp:0,spawn:1})
    }
    const pair=compare(w,other)
    pair.step({travel:bundled.region.id})
    for(const i of [0,-1])assert.equal(w.regions[0].beasts.at(i).spawn,0)
    for(let i=0;i<40;i++)pair.step({travel:bundled.region.id})
    assert.equal(old.player(w).regionId,bundled.region.id)
    pair.reload()
    for(let i=0;i<5;i++)pair.step({travel:w.regions[0].id})
    assert.equal(old.player(w).regionId,w.regions[0].id)
  }
})
test('B2 crowded first spawn uses row-major fallback and a later failure retries ten local ticks later',()=>{
  // Only one row is open. The four eligible spawn cells touch their neighbours.
  const p=structuredClone(bundled),w=old.createWorld(10,'Arden',0,0),other=engine.createWorld(10,'Arden',0,0)
  Object.assign(p.region,{width:14,height:9,layout:Array(9).fill('#'.repeat(14)),capacity:4,
    camps:[{x:1,y:4},{x:12,y:4}]})
  p.region.layout[4]='#............#'
  p.link.entry={x:4,y:4}
  const r=old.install(w,p),actual=engine.install(other,p)
  assert.deepEqual(actual,r)
  assert.deepEqual(r.beasts.map(b=>b.x),[6,9,7,8])
  assert.equal(r.rng,203243958)
  for(const state of [r,actual])Object.assign(state.beasts[0],{hp:0,spawn:1})
  const pair=compare(w,other)
  for(let i=0;i<4;i++)pair.step()
  assert.equal(r.beasts[0].spawn,11)
})
