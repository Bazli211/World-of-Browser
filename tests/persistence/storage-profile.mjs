// Portable payload sizes are UTF-8 bytes. Stored sizes include UTF-8 keys and
// values in the transactional adapter, excluding browser-specific page overhead.
import assert from 'node:assert/strict'
import {cpus,platform,arch} from 'node:os'
import {tick} from '../../src/engine.ts'
import {encode,lengthOf} from '../../src/persistence/codec.ts'
import {changes,editSurface} from '../../src/persistence/surface.ts'
import {MemoryStore} from '../../src/persistence/database.ts'
import {Vault} from '../../src/persistence/vault.ts'
import {basin} from './world.mjs'
import {faultMatrix} from './faults.mjs'

const now=()=>performance.now()
const mem=()=>process.memoryUsage().heapUsed
const {w,p,r}=basin(21,288,288)
const edits=[]
for(let cy=0;cy<9&&edits.length<65;cy++)for(let cx=0;cx<9&&edits.length<65;cx++){
  for(let i=200;i<900;i++){
    const x=cx*32+i%32,y=cy*32+(i>>5)
    if(p.read(x,y)!=='.'||p.sites.some(s=>s.x===x&&s.y===y))continue
    edits.push({x,y,tile:':'})
    break
  }
}
editSurface(w,r,edits)
assert.equal(changes(r).flatMap(part=>part.chunks).length,65)
const db=new MemoryStore(),vault=new Vault(db)
const initial=await encode(w),writer=await (await vault.preview(initial)).confirm()
const initialKeys=db.rows.size,initialBytes=db.bytes()
const samples=[]
let future,heap=mem()
for(let n=1;n<=100;n++){
  const equal=n%10===1
  if(!equal)assert.ok(JSON.stringify([tick(w),w])===future)
  const start=now(),raw=await encode(w),exportMs=now()-start
  const put=[]
  db.fault=(name,k)=>{if(name==='put:after'&&k.includes('/body/'))put.push(k)}
  db.peak=db.bytes()
  const phase={}
  vault.hook=name=>{if(name.endsWith(':after'))phase[name.split(':')[0]]=db.bytes()}
  const t=now(),saved=writer.save(w),captureMs=now()-t
  const receipt=await saved,saveMs=now()-t
  const u=now(),copy=await vault.read(writer.id),restoreMs=now()-u
  assert.ok(copy.raw===raw)
  assert.equal(receipt.serial,n+1)
  assert.equal(copy.source,'latest')
  assert.equal(receipt.writes,put.length)
  assert.equal(receipt.writes,equal?0:1)
  const newest=JSON.parse(db.rows.get(writer.id+'/root/'+receipt.serial%2))
  const rewrites=put.map(k=>newest.manifest.files[newest.refs.indexOf(k)].id)
  assert.deepEqual(rewrites,equal?[]:['world'])
  const v=now(),effects=tick(copy.world),resumedTickMs=now()-v
  future=JSON.stringify([effects,copy.world])
  heap=Math.max(heap,mem())
  samples.push({n,tick:w.tick,equal,exportBytes:lengthOf(raw),storedBytes:db.bytes(),peakBytes:db.peak,
    stagedBytes:phase.stage,preCleanupBytes:phase.publish,keys:db.rows.size,rewrites,
    exportMs,captureMs,saveMs,restoreMs,resumedTickMs})
}
const roots=[0,1].map(i=>JSON.parse(db.rows.get(writer.id+'/root/'+i)))
const expected=new Set(roots.flatMap(x=>x.refs))
assert.equal(db.rows.size,expected.size+6) // two roots, head, catalogue, selected and intent
assert.deepEqual(new Set([...db.rows.keys()].filter(k=>k.includes('/body/'))),expected)
const finalKeys=db.rows.size,finalBytes=db.bytes()
const rootBytes=db.bytes(new Map([...db.rows].filter(([k])=>k.includes('/root/'))))
db.rows.delete(roots[1].refs[0])
const fallback=await vault.read(writer.id)
assert.equal(fallback.source,'fallback')
assert.equal(fallback.serial,100)
const faults=await faultMatrix()
function stats(k){
  const data=samples.map(row=>row[k]).sort((a,b)=>a-b)
  return {p50:data[49],p95:data[94],p99:data[98],max:data[99]}
}
const metrics=Object.fromEntries(['exportBytes','storedBytes','peakBytes','exportMs','captureMs','saveMs','restoreMs','resumedTickMs'].map(k=>[k,stats(k)]))
const summary={
  env:{node:process.version,platform:platform(),arch:arch(),cpu:cpus()[0].model},
  method:'In-memory transaction adapter including instrumentation, UTF-8 keys + values, no IDB page overhead',
  seed:21,width:288,height:288,changedChunks:65,rotations:samples.length,
  equalSaves:samples.filter(s=>s.equal).length,rewrittenBodies:samples.flatMap(s=>s.rewrites).length,
  terrainRewrites:0,initialBytes,initialKeys,finalKeys,finalBytes,rootBytes,metrics,
  heapHighWaterSampleBytes:heap,maxProcessRssKiB:process.resourceUsage().maxRSS,
  synchronousCapturesOver100ms:samples.filter(s=>s.captureMs>=100).length,
  deliberateMissingLatestBodyFallbacks:1,normalFallbacks:0,
  injectedFaults:faults.length,previous:faults.filter(f=>f.recovered==='previous').length,
  new:faults.filter(f=>f.recovered==='new').length
}
console.log(JSON.stringify({summary,samples,faults},null,2))
