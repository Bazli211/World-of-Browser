// Single-process, alternating execution order. Nothing observes or times
// individual actor decisions. Heap deltas include compiler and GC noise.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {engine,hash} from '../refund/stage.mjs'
async function modules(dir){
  return {...await engine(dir),...await import(pathToFileURL(resolve(dir,'src/regions.ts')))}
}
const old=await modules(process.argv[2]||'.accepted'),current=await modules('.')
const bytes=()=>{global.gc();return process.memoryUsage().heapUsed}
const pct=(a,q)=>a[Math.ceil(a.length*q)-1]
const ratios=[]
for(const size of [128,256,1000]){
  const seed=old.start(0,false,21,size)
  for(let i=0;i<6;i++)assert(old.switchHero(seed,{name:'Alex'+i,race:i%2,affinity:0},'auto'))
  const raw=await old.encode(seed)
  for(const blocked of [false,true]){
    const players=[old,current].map(mod=>({mod,times:[],heap:[],searches:0,local:0}))
    for(let pass=-1;pass<3;pass++)for(const row of pass%2?[...players].reverse():players){
      const m=row.mod,w=await m.decode(raw)
      assert.equal(await m.encode(w),raw)
      const [,r]=w.regions,home=m.camp(r,0),index=m.ground(r)
      // Synthetic, motionless opposition. Only one funded, unbound actor is
      // eligible to try a local route. Protect the same four neighbors.
      for(const region of w.regions)for(const b of region.beasts)b.spawn=10000
      for(const h of w.heroes)h.nextTrip=10000
      const h=w.heroes[0]
      Object.assign(h,{regionId:r.id,x:home.x+3,y:home.y,ore:blocked?9:0})
      const wall=[[-1,0],[1,0],[0,1],[0,-1]].map(([dx,dy])=>({x:h.x+dx,y:h.y+dy}))
      index.router.restrict(wall)
      const before=bytes()
      for(let n=0;n<400;n++){
        const start=performance.now()
        m.tick(w)
        const ms=performance.now()-start
        if(pass>=0&&n>=100)row.times.push(ms)
      }
      assert.equal(h.reinforcement,0)
      assert.equal(h.ore,blocked?9:0)
      assert.equal(h.x,home.x+3)
      assert.equal(h.y,home.y)
      assert.equal(w.heroes.length,10)
      if(pass>=0){
        row.heap.push(bytes()-before)
        row.searches+=index.router.stats.searches
        row.local+=index.router.stats.local
      }
    }
    const [parent,candidate]=players.map(({times,heap,searches,local})=>{
      times.sort((a,b)=>a-b)
      return {samples:times.length,p50:pct(times,.5),p95:pct(times,.95),p99:pct(times,.99),max:times.at(-1),
        retainedHeapDelta:heap,searches,local}
    })
    const ratio=candidate.p50/parent.p50
    ratios.push(ratio)
    console.log(JSON.stringify({size,roster:10,blocked,start:hash(raw),parent,candidate,ratio}))
  }
}
ratios.sort((a,b)=>a-b)
console.log(JSON.stringify({medianRatio:(ratios[2]+ratios[3])/2}))
