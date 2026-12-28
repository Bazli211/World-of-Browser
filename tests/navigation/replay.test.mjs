import {legacy as asOld,historical} from '../forge/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {tick,switchHero} from '../../src/engine.ts'
import {assign} from '../../src/expeditions.ts'
import {arrive} from '../../src/exploration.ts'
import {ground,reader,open} from '../../src/regions.ts'
import {closeCrossings,stageRegion} from '../../src/generated.ts'
import {landscape} from '../../src/landscape.ts'
import {across,basin} from './fixtures.mjs'

function journey(mode){
  const p=landscape(21),pages=new Map(),cols=Math.ceil(p.width/32)
  let fail=false,loads=0,reads=0
  function page(x,y){
    if(fail)return
    const k=y*cols+x
    if(!pages.has(k)){
      if(mode==='evict')pages.clear()
      pages.set(k,p.page(x,y));loads++
    }
    return pages.get(k)
  }
  const terrain={page,read(x,y){
    reads++
    const b=page(x>>5,y>>5)
    return b&&String.fromCharCode(b[32*(y&31)+(x&31)])
  }}
  let {w,r,h}=basin(21,{p,terrain}),router=ground(r).router
  const [a,b]=across(p)
  Object.assign(h,a,{regionId:r.id});arrive(w,h)
  assign(w,h,b)
  function reset(){
    pages.clear()
    if(mode==='warm'||mode==='reverse'){
      const all=Array.from({length:cols*Math.ceil(p.height/32)},(_,i)=>i)
      if(mode==='reverse')all.reverse()
      for(const k of all)page(k%cols,Math.floor(k/cols))
    }
  }
  reset()
  reads=loads=0
  const hash=createHash('sha256'),bridges=p.sites.filter(s=>s.kind==='bridge')
  let arrived=0,replan=0,priorSearches,priorReads=0,priorLoads=0
  const stats={searches:0,expanded:0,loads:0,local:0,peakLocal:0,peakGraph:0}
  function account(){
    for(const k in stats)stats[k]=k.startsWith('peak')?Math.max(stats[k],router.stats[k]):stats[k]+router.stats[k]
  }
  while(w.tick<14000&&h.trip){
    if(w.tick===60)closeCrossings(w,r,[bridges[0].id])
    if(w.tick===90)closeCrossings(w,r,bridges.map(s=>s.id))
    if(w.tick===96){
      assert.equal(h.trip.waiting,'disconnected')
      priorSearches=router.stats.searches
    }
    if(w.tick===120){
      assert.equal(router.stats.searches,priorSearches)
      if(mode!=='cold'){
        // Test snapshot, not a game save. Recreate the source and graph from
        // the same plan. Only the authoritative region lists its closures.
        account()
        priorReads=reads;priorLoads=loads
        w=JSON.parse(JSON.stringify(w));r=w.regions[1];h=w.heroes[0]
        r[reader]=basin(21,{p,terrain}).r[reader]
        router=ground(r).router
        reset()
        reads=priorReads;loads=priorLoads
        closeCrossings(w,r,r.roadblocks)
        assert.ok(bridges.every(s=>!open(r,s)))
        priorSearches=router.stats.searches
      }
    }
    if(w.tick===150){
      assert.equal(router.stats.searches,priorSearches)
      closeCrossings(w,r,[bridges[1].id])
    }
    if(mode==='evict'&&w.tick%61===0)router.evict()
    if(w.tick===152&&mode!=='cold'){
      const before=JSON.stringify(w)
      router.evict();fail=true
      assert.throws(()=>tick(w),/unavailable/i)
      assert.equal(JSON.stringify(w),before)
      fail=false
    }
    const t=performance.now()
    const fx=tick(w)
    if(w.tick===153)replan=performance.now()-t
    hash.update(JSON.stringify([fx,h.x,h.y,h.trip?.waiting]))
    if(w.tick%100===0)hash.update(JSON.stringify(asOld(w)))
    if(h.x===b.x&&h.y===b.y)arrived||=w.tick
  }
  assert.ok(arrived&&!h.trip)
  assert.deepEqual([h.x,h.y],[a.x,a.y])
  account()
  const digest=hash.update(JSON.stringify(asOld(w))).digest('hex')
  console.log('D7 replay',JSON.stringify({mode,digest,arrived,returned:w.tick,loads,reads,stats,
    footprint:router.footprint,replanTickMs:+replan.toFixed(4)}))
  return digest
}
test('D7 cold run equals warm, reverse and one-page replay through closure, snapshot and retry',()=>{
  const first=journey('cold')
  for(const mode of ['warm','reverse','evict'])assert.equal(journey(mode),first)
})
test('D7 a rotating global limit admits at most eight travellers without starving any ID',()=>{
  const {w,r}=basin(21,{p:landscape(21,256,160)})
  for(let i=0;i<6;i++)assert.ok(switchHero(w,{name:'Reed'+i,race:i%2,affinity:i%4},'auto'))
  const heroes=w.heroes.slice(0,-1)
  assert.equal(heroes.length,9)
  for(const h of heroes){
    Object.assign(h,{regionId:r.id,x:14,y:8,mode:'auto'});arrive(w,h)
    assign(w,h,{x:45,y:8})
  }
  let peak=0
  for(let i=0;i<30;i++){
    const prev=heroes.map(h=>h.x)
    tick(w)
    peak=Math.max(peak,heroes.filter((h,j)=>h.x!==prev[j]).length)
  }
  assert.equal(peak,8)
  assert.ok(heroes.every(h=>h.x===22))
})
test('D7 a staged rebuild retains closures and rejects a concurrent access change',()=>{
  const {w,r,p}=basin(21,{p:landscape(21,256,160)})
  const a=p.sites.find(s=>s.kind==='bridge')
  const stale=stageRegion(w,r,p)
  closeCrossings(w,r,[a.id])
  while(!stale.slice()){}
  assert.throws(()=>stale.commit(),/stale/)
  assert.equal(open(r,a),false)
  const fresh=stageRegion(w,r,p)
  while(!fresh.slice()){}
  const next=fresh.commit()
  assert.deepEqual(next.roadblocks,[a.id])
  assert.equal(open(next,a),false)
  closeCrossings(w,next,[])
  assert.equal(open(next,a),true)
})
