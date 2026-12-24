import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {cpus} from 'node:os'
import {basin} from './world.mjs'
import {encode,decode,lengthOf} from '../../src/persistence/codec.ts'
import {editSurface} from '../../src/persistence/surface.ts'
import {ground,reader} from '../../src/regions.ts'
import {tick} from '../../src/engine.ts'

const samples=[],clock=()=>performance.now()
const classicBytes=readFileSync('index.html').length
assert.ok(classicBytes<=204800)
for(const [width,height] of [[128,128],[173,193],[1000,1000]]){
  const {w,r,p}=basin(21,width,height)
  const q={x:0,y:0,tile:':'}
  for(let i=65;i<width*height;i++){
    const x=i%width,y=Math.floor(i/width)
    if(p.read(x,y)==='.'&&!p.sites.some(s=>s.x===x&&s.y===y)){
      Object.assign(q,{x,y})
      break
    }
  }
  for(const scenario of ['zero','one','repeat','notes']){
    if(scenario==='one')editSurface(w,r,[q])
    if(scenario==='repeat')for(let i=0;i<64;i++)editSurface(w,r,[q])
    if(scenario==='notes'){
      const ids=p.sites.map(s=>s.id)
      w.heroes[0].notes={known:ids,visited:ids.toReversed()}
    }
    global.gc?.()
    const start=clock(),task=encode(w),captureMs=clock()-start,raw=await task,exportMs=clock()-start
    const {manifest,bodies}=JSON.parse(raw)
    assert.equal(JSON.parse(bodies[0]).regions[2].terrain.length,0)
    const load=clock(),v=await decode(raw),restoreMs=clock()-load
    assert.equal(await encode(v),raw)
    const b=v.regions[2],resume=clock()
    tick(v)
    const firstMs=clock()-resume
    assert.notEqual(ground(b),ground(r))
    assert.equal(b[reader](q.x,q.y),scenario==='zero'?'.':':')
    const row={width,height,scenario,heroes:w.heroes.length,exportBytes:lengthOf(raw),
      bodies:manifest.files.map(f=>f.bytes),captureMs,exportMs,restoreMs,firstMs,
      heapBytes:process.memoryUsage().heapUsed,rssPeakKiB:process.resourceUsage().maxRSS}
    if(scenario==='repeat')assert.equal(row.exportBytes,samples.at(-1).exportBytes)
    samples.push(row)
  }
}
const sizes=samples.filter(v=>v.scenario==='zero').map(v=>v.exportBytes)
assert.ok(Math.max(...sizes)-Math.min(...sizes)<1024)
console.log(JSON.stringify({env:{node:process.version,cpu:cpus()[0].model},classicBytes,samples},null,2))
