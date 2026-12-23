// Single Node process. Run with --expose-gc and a pinned WOB_B1 checkout.
// Never include collection, logging, setup, input selection or JSON in tick time.
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {performance} from 'node:perf_hooks'
import assert from 'node:assert/strict'
import {plan,backing} from './region.mjs'
import {prepare,finish} from '../../tests/reach/fixtures.mjs'
import {tick,createWorld} from '../../src/engine.ts'
import {reader} from '../../src/regions.ts'
import {start,cache,actions} from './fixture.mjs'
const prior=file=>import(pathToFileURL(resolve(process.env.WOB_B1||'.b1','src',file+'.ts')))
const base=await prior('engine'),priorReader=(await prior('regions')).reader
const report={runtime:process.version,ground:[],ticks:[],generated:[]}
const now=()=>performance.now()
function stats(samples){
  const a=samples.toSorted((x,y)=>x-y)
  const pick=q=>+a[Math.ceil(q*a.length)-1].toFixed(6)
  return {n:a.length,p50:pick(.5),p95:pick(.95),p99:pick(.99),max:pick(1)}
}
function live(){
  global.gc()
  return process.memoryUsage().heapUsed
}
function build(seed,mode){
  const p=plan(seed,1000),times=[]
  live()
  const index=prepare(p,mode)
  do{
    const t=now()
    index.slice()
    times.push(now()-t)
  }while(!index.ready)
  const preparation=times.reduce((a,b)=>a+b)
  // Conservative estimate: post-GC JS heap delta plus explicitly counted typed
  // storage. Small inline buffers may count twice. Excludes source and native GC.
  // Sample live heap separately from time. Keep the measurement index alive
  // through the final reading. Exclude the caller's source-page cache.
  const beforePeak=live()
  const extra=prepare(p,mode)
  let peak=0,retained=0
  for(let i=1;i<=2048;i++){
    extra.slice()
    if(i%128===0||i===1023||i===2047){
      const bytes=live()-beforePeak
      peak=Math.max(peak,bytes+extra.stats.peakBuffers)
      if(i===2048)retained=bytes+extra.stats.retainedBuffers
    }
  }
  assert.equal(extra.stats.excluded,index.stats.excluded)
  const points=[]
  for(let i=0;i<8192;i++)points.push({x:i*71%1000,y:Math.floor(i/31)*119%1000})
  let digest=0
  const start=now()
  for(const point of points)digest+=index.component(point)
  const queryNs=(now()-start)*1e6/points.length
  return {seed,mode,preparation,queryNs,digest,slices:stats(times),retainedEstimate:retained,sampledPeak:peak,...index.stats}
}
for(const seed of [7,21,42,31,47,83]){
  const methods=['sparse','mask','local']
  const results=methods.map((_,i)=>build(seed,methods[(i+report.ground.length/3)%3]))
  assert.equal(new Set(results.map(row=>row.digest)).size,1)
  report.ground.push(...results)
}
function attach(w,old){
  cache(w,'warm')
  if(old)for(const r of w.regions){
    Object.defineProperty(r,priorReader,{value:r[reader]})
    delete r[reader]
  }
}
for(const name of ['four','ten','twoSeats']){
  const runs=[[],[]],days=[[],[]]
  for(const [i,seed] of [7,31,47,83].entries()){
    const initial=start(seed,name)
    let control
    for(const k of [i%2,1-i%2]){
      const w=structuredClone(initial),step=k?tick:base.tick
      attach(w,!k)
      for(let j=0;j<(i?6000:600);j++){
        const [cmd,guest]=actions(w,name),t=now()
        step(w,cmd,guest)
        const elapsed=now()-t
        if(i)(w.tick%600?runs:days)[k].push(elapsed)
      }
      const raw=JSON.stringify(w)
      control??=raw
      assert.equal(raw===control,true,name+' '+seed)
    }
  }
  for(const k of [0,1])report.ticks.push({name,implementation:k?'candidate':'B.1',ordinary:stats(runs[k]),day:stats(days[k])})
}
// Profile the real forced-respawn loop including one-page churn and a failed
// first read. A failure must consume no RNG, clock or actor state.
for(const limit of [1,1024])for(const seed of [7,21,42,31,47,83]){
  const p=plan(seed,1000),w=createWorld(seed,'Ira',0,0),r=w.regions[0]
  for(const h of w.heroes.slice(1))h.mode='dormant'
  Object.assign(w.heroes[0],{x:16,y:8})
  Object.assign(r,{width:1000,height:1000,terrain:[]})
  const b=backing(p,limit)
  let missing=false
  const read=(x,y)=>missing?undefined:b.read(x,y)
  r[reader]=Object.assign(read,{ground:finish(prepare(p,'sparse',undefined,read))})
  const failed=[],success=[],reads=[]
  for(let j=0;j<599;j++){
    for(const beast of r.beasts)Object.assign(beast,{hp:0,spawn:r.clock+1})
    const raw=JSON.stringify(w)
    missing=true
    const t=now()
    try{tick(w);assert.fail('missing tick accepted')}catch(e){
      failed.push(now()-t)
      assert.match(e.message,/unavailable terrain/)
    }
    assert.equal(JSON.stringify(w)===raw,true)
    missing=false
    const before=b.stats.reads,start=now()
    tick(w)
    success.push(now()-start)
    reads.push(b.stats.reads-before)
  }
  report.generated.push({seed,limit,failed:stats(failed),retry:stats(success),readsPerTick:stats(reads),...b.stats})
}
console.log(JSON.stringify(report,null,2))
