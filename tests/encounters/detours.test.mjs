import {legacy as asOld,historical} from '../forge/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {modules,cases,follow,fresh,saved} from './stops.mjs'
const e=await modules()
for(const [seed,size,site] of cases.slice(0,4)){
  test('Ordinary travel and return '+[seed,size,site].join(' '),()=>{
    const w=fresh(e,seed,size)
    const result=follow(e,w,site,true)
    console.log('G21_ROUTE',seed,size,site,result)
    assert(result.home&&result.reached&&!result.falls&&!result.warning)
    const {peakLocal,peakGraph}=e.ground(w.regions[1]).router.stats
    assert(peakLocal>0&&peakLocal<=1024&&peakGraph>0&&peakGraph<=4096)
  })
}
test('Import the blocked return and resume a second time during its detour',async()=>{
  const raw=saved('return-803'),a=await e.decode(raw)
  assert.equal(historical(await e.encode(a)),raw)
  const r=a.regions[1],gate=a.regions[0].id,h=e.player(a)
  assert.deepEqual([a.tick,h.x,h.y],[803,116,8])
  for(let i=0;i<60;i++)e.tick(a,{travel:gate,attack:true})
  assert(h.y>8)
  const b=await e.decode(await e.encode(a))
  while(a.tick<1800&&h.regionId===r.id){
    if(a.tick%17===0)e.ground(b.regions[1]).router.evict()
    const input={travel:gate,attack:true},before={...h}
    assert.deepEqual(e.tick(a,input),e.tick(b,input))
    if(h.regionId===r.id)assert(Math.abs(before.x-h.x)+Math.abs(before.y-h.y)<=1)
  }
  assert.equal(h.regionId,gate)
  assert.equal(h.falls,0)
  assert.equal(await e.encode(a),await e.encode(b))
  console.log('G21_RETURN',a.tick)
})
