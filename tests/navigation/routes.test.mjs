import test from 'node:test'
import assert from 'node:assert/strict'
import {landscape} from '../../src/landscape.ts'
import {prepareGround} from '../../src/ground.ts'
import {routes} from '../../src/routes.ts'
import {shapes} from '../reach/fixtures.mjs'
import {across,seeds} from './fixtures.mjs'

function walk(route,start,goal,read){
  let pos=start,n=0
  while(pos.x!==goal.x||pos.y!==goal.y){
    const next=route.step(pos,goal)
    assert.ok(next&&++n<=4096)
    assert.equal(Math.abs(next.x-pos.x)+Math.abs(next.y-pos.y),1)
    assert.ok('.,:='.includes(read(next.x,next.y)))
    pos=next
  }
  return n
}
test('D1 endpoints only, both ways across a million-tile region',()=>{
  const lengths=[]
  for(const seed of seeds){
    const p=landscape(seed),route=routes(p.width,p.height,p.page)
    const index=prepareGround(p,0,p.entry,p.sites,p.page,p.read,'sparse',undefined,route.observe)
    for(let i=0;i<2048;i++)index.slice()
    assert.ok(index.ready)
    const [a,b]=across(p)
    const out=walk(route,a,b,p.read)
    route.evict()
    const back=walk(route,b,a,p.read)
    assert.ok(route.stats.peakGraph<=4096&&route.stats.peakLocal<=1024)
    assert.ok(route.footprint.pages<=8&&route.footprint.fields<=8)
    lengths.push([seed,out,back])
  }
  console.log('D1 endpoints',JSON.stringify(lengths))
})
test('D1 same-page detour must leave and reenter its page through two distinct seams',()=>{
  const rows=shapes(),height=rows.length,width=rows[0].length
  const read=(x,y)=>rows[y]?.[x]
  const page=(x,y)=>Uint8Array.from({length:1024},(_,i)=>read(x*32+i%32,y*32+(i>>5))?.charCodeAt(0)||0)
  const a={x:31,y:12},b={x:31,y:14},route=routes(width,height,page)
  const index=prepareGround({id:'test.area:ring',seed:0,version:2,width,height},0,a,[b],page,read,'sparse',undefined,route.observe)
  while(!index.slice()){}
  assert.equal(walk(route,a,b,read),4)
  assert.equal(route.step(a,{x:31,y:4}),undefined)
  assert.equal(route.step(a,b,q=>q.x===32),undefined)
})
