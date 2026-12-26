// CPU and memory for fresh level-one expeditions. Browser and disk costs are
// measured separately. No timestamps or instrumentation enter the simulation.
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {prepareFrontier,signpost} from '../../src/frontier.ts'
import {player,switchHero,tick} from '../../src/engine.ts'
import {ground} from '../../src/regions.ts'
import {DAY} from '../../src/civ.ts'
import {MemoryStore} from '../../src/persistence/database.ts'
import {probe} from '../../src/persistence/vault.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
const now=()=>performance.now()
function stats(a){
  assert(a.length)
  a.sort((x,y)=>x-y)
  const p=x=>a[Math.ceil(x*a.length)-1]
  return {n:a.length,p50:p(.5),p95:p(.95),p99:p(.99),max:p(1)}
}
for(const size of [128,256,1000])for(const roster of [4,10]){
  const samples={generation:[],encode:[],load:[],save:[],ordinary:[],combat:[],day:[]}
  const memory=[]
  let bytes,gzip
  for(const seed of [1,21,53]){
    const start=now(),draft=prepareFrontier(seed,size,'Rowan',0,0)
    while(!draft.stage.slice()){}
    const w=draft.finish()
    samples.generation.push(now()-start)
    for(let i=w.heroes.length;i<roster;i++)assert(switchHero(w,{name:'Scout'+i,race:i%2,affinity:i%4},'auto'))
    if(roster>4)assert(switchHero(w,{id:1},'auto'))
    assert.equal(w.heroes.length,roster)
    const vault=await probe(new MemoryStore())
    const writer=await (await vault.preview(await encode(w))).confirm()
    const r=w.regions[1],goal=ground(r).sites.find(s=>s.name==='Sun Spire')
    for(let n=1;n<=DAY*2;n++){
      const h=player(w)
      // Initial attack in the Vale, then attack while following the trail.
      const input=n<=60?{attack:true}:h.regionId!==r.id?{travel:r.id}:{goal,attack:true}
      const t=now(),fx=tick(w,input)
      signpost(r,h)
      samples[n%DAY===0?'day':fx.length?'combat':'ordinary'].push(now()-t)
      if(n%DAY===0){
        const before=now(),raw=await encode(w),done=now()
        const copy=await decode(raw)
        samples.load.push(now()-done)
        samples.encode.push(done-before)
        assert.equal(await encode(copy)===raw,true)
        const t=now(),receipt=await writer.save(w)
        samples.save.push(now()-t)
        assert.equal(receipt.tick,n)
        assert.equal(await encode((await vault.read(writer.id)).world)===raw,true)
        bytes=Buffer.byteLength(raw);gzip=gzipSync(raw).length
      }
    }
    global.gc?.()
    const {rss,heapUsed,arrayBuffers}=process.memoryUsage()
    memory.push({seed,rss,heapUsed,arrayBuffers})
  }
  console.log('G7_SOLO',JSON.stringify({size,roster,bytes,gzip,memory,...Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,stats(v)]))}))
}
