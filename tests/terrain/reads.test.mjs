import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,old,reference} from './reference.mjs'
import {open,clear,tile,reader,key,neighbours,validateTerrain} from '../../src/regions.ts'
const before=await reference('regions')

test('B1 every cell, key, neighbour order and sight rule matches in all authored maps',()=>{
  const w=fresh()
  old.install(w,before.bundled)
  for(const r of w.regions){
    for(let y=0;y<r.height;y++)for(let x=0;x<r.width;x++){
      const p={x,y}
      assert.equal(tile(r,p),before.tile(r,p))
      assert.equal(key(r,p),before.key(r,p))
      assert.equal(open(r,p),before.open(r,p))
      assert.equal(clear(r,p),!'#O'.includes(before.tile(r,p)))
      assert.deepEqual(neighbours(r,p),before.neighbours(r,p))
    }
  }
})
test('B1 invalid coordinates never reach a backing reader or acquire a valid key',()=>{
  const r={width:80,height:48,get terrain(){assert.fail('unexpected row read')},
    [reader](){assert.fail('unexpected cell read')}}
  for(const n of [-1,0.25,NaN,Infinity,-Infinity,Number.MAX_VALUE,'2',null,undefined]){
    for(const p of [{x:n,y:3},{x:3,y:n},{x:80,y:23},{x:1,y:48}]){
      assert.equal(open(r,p),false)
      assert.equal(clear(r,p),false)
      assert.equal(tile(r,p),'#')
      assert.deepEqual(neighbours(r,p),[])
      assert.throws(()=>key(r,p))
    }
  }
  assert.equal(key(r,{x:0,y:24}),1920)
})
test('B1 a legal point requests one tile, missing cells and malformed maps fail closed',()=>{
  const r=fresh().regions[1],reads=[]
  assert.throws(()=>open({width:1,height:1,terrain:['']},{x:0,y:0}))
  r[reader]=(x,y)=>{reads.push([x,y]);return r.terrain[y][x]}
  assert.equal(open(r,{x:40,y:25}),false)
  assert.equal(clear(r,{x:40,y:25}),true)
  assert.deepEqual(reads,[[40,25],[40,25]])
  for(const bad of [undefined,'','?',42,'...']){
    r[reader]=()=>bad
    assert.throws(()=>tile(r,{x:40,y:25}))
    const rows=r.terrain.slice()
    rows[0]=bad
    assert.throws(()=>validateTerrain({...r,terrain:rows}))
  }
})
