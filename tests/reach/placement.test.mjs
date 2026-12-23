import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,tick,switchHero} from '../../src/engine.ts'
import {reader,ground} from '../../src/regions.ts'
import {stageRegion} from '../../src/generated.ts'
import {fromRows} from './fixtures.mjs'

function proposal(w,rows,revision=1){
  const read=(x,y)=>rows[y][x]
  return stageRegion(w,w.regions[0],{width:rows[0].length,height:rows.length,version:1,revision,
    seed:w.seed,entry:{x:5,y:10},sites:[],read,
    page:(cx,cy)=>Uint8Array.from({length:1024},(_,i)=>rows[cy*32+(i>>5)]?.[cx*32+i%32]?.charCodeAt(0)??0)
  },true)
}
function load(draft){
  assert.match(draft.status,/Checking walking routes/)
  while(!draft.slice()){}
  assert.equal(draft.status,'Ready')
  return draft.commit()
}
test('stage an initial population off-world, check fixed positions, camps and invalidate older routes',()=>{
  const w=createWorld(7,'Ada',0,0),old=w.regions[0],before=JSON.stringify(w)
  const rows=Array.from({length:64},()=>Array(64).fill('.'))
  for(const [x,y] of [[9,9],[9,11],[8,10],[10,10]])rows[y][x]='#'
  const draft=proposal(w,rows)
  assert.throws(()=>draft.commit(),/unavailable/)
  assert.equal(JSON.stringify(w),before)
  const r=load(draft)
  assert.notEqual(old,r)
  assert.equal(r.beasts.length,16)
  assert.ok(r.beasts.every(b=>ground(r).same(b)))
  assert.ok(!r.beasts.some(b=>b.x===9&&b.y===10))
  const state=JSON.stringify(w)
  const bad=structuredClone(rows)
  bad[10][29]='#'
  assert.throws(()=>load(proposal(w,bad,2)),/required/)
  assert.equal(w.regions[0],r)
  assert.equal(JSON.stringify(w),state)
  assert.ok(ground(r).ready)
  w.heroes[0].journey='old.route'
  load(proposal(w,rows,3))
  assert.ok(!ground(r).ready)
  assert.equal(w.heroes[0].journey,'')
})
test('insufficient initial reserve aborts staging, random exhaustion defers 10 local ticks',()=>{
  const w=createWorld(21,'Eve',0,0),r=w.regions[0]
  const rows=Array.from({length:64},()=>Array(64).fill('#'))
  for(let x=5;x<=29;x++)rows[10][x]='.'
  for(const h of w.heroes.slice(1)){h.mode='dormant';h.y=10}
  for(let i=0;i<8;i++)w.heroes.push({...w.heroes[0],mode:'auto',x:5+i*3})
  const before=JSON.stringify(w)
  assert.throws(()=>load(proposal(w,rows)),/No room/)
  assert.equal(JSON.stringify(w),before)
  w.heroes.splice(3)
  for(let x=6;x<=29;x++)rows[10][x]='#'
  const index=fromRows(rows,{x:5,y:10})
  let reads=0
  r[reader]=Object.assign((x,y)=>{reads++;return rows[y][x]},{ground:index})
  Object.assign(r,{width:64,height:64,terrain:[]})
  r.beasts.length=1
  Object.assign(r.beasts[0],{hp:0,spawn:1})
  const rng=r.rng
  tick(w)
  assert.equal(reads,100)
  assert.equal(r.beasts[0].spawn,11)
  let expected=rng
  for(let i=0;i<200;i++)expected=(Math.imul(expected,1664525)+1013904223)>>>0
  assert.equal(r.rng,expected)
  assert.throws(()=>switchHero(w,{name:'Ash',affinity:1,race:1},'auto'))
})
test('boss respawn outside entry area cannot publish an invalid world',()=>{
  const w=createWorld(7,'Ada',0,0),r=w.regions[0]
  const rows=Array.from({length:r.height},()=>Array(r.width).fill('.'))
  for(const [x,y] of [[1,2],[2,1],[3,2],[2,3]])rows[y][x]='#'
  r[reader]=Object.assign((x,y)=>rows[y][x],{ground:fromRows(rows)})
  w.addons=[{bosses:[{id:'test:boss',x:2,y:2}]}]
  Object.assign(r.beasts[0],{boss:'test:boss',spawn:1,hp:0})
  const before=JSON.stringify(w)
  assert.throws(()=>tick(w))
  assert.equal(JSON.stringify(w),before)
})
