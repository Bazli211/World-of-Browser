// Run from a candidate checkout with a trusted E.1 checkout as argv[2].
// Only persisted strings cross the boundary. Each engine owns its live world.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {cpus,platform,arch,availableParallelism} from 'node:os'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {basin} from '../../tests/persistence/world.mjs'
import {changes,editSurface} from '../../src/persistence/surface.ts'

const sha=data=>createHash('sha256').update(data).digest('hex')
const prior=process.argv[2]
assert.ok(prior,'Supply an E.1 checkout')
assert.equal(sha(readFileSync(resolve(prior,'src/persistence/vault.ts'))),
  '125aade47497d97b3b4f971859e2047071da577ea82f4d620e9dcb8826eb50ba')
async function version(path,label){
  const url=name=>pathToFileURL(resolve(path,'src/'+name+'.ts')).href
  const {tick}=await import(url('engine'))
  const {MemoryStore}=await import(url('persistence/database'))
  const {Vault}=await import(url('persistence/vault'))
  const codec=url('persistence/codec'),vault=url('persistence/vault')
  const {encode,decode}=await import(codec)
  return {label,Vault,MemoryStore,encode,decode,tick,vault}
}
const old=await version(prior,'E.1'),current=await version('.','E.2')
const separate=process.argv.includes('--separate')
const {tick,encode}=current
const handoffs=[]
function edited(seed,size,count){
  const {w,p,r}=basin(seed,size,size),edits=[]
  for(let cy=0;cy<size/32&&edits.length<count;cy++)for(let cx=0;cx<size/32&&edits.length<count;cx++){
    for(let i=200;i<900;i++){
      const x=cx*32+i%32,y=cy*32+(i>>5)
      if(p.read(x,y)!=='.'||p.sites.some(s=>s.x===x&&s.y===y))continue
      edits.push({x,y,tile:':'})
      break
    }
  }
  if(count)editSurface(w,r,edits)
  assert.equal(changes(r).flatMap(part=>part.chunks).length,count)
  return w
}

async function transfer(a,b,raw,mode){
  const db=new a.MemoryStore(),v=new a.Vault(db)
  const first=await (await v.preview(raw)).confirm(),id=first.id
  a.tick(first.world)
  await first.save(first.world)
  if(mode!=='equal')a.tick(first.world)
  v.hook=p=>{
    if(p===(mode==='staged'?'verify:before':'cleanup:before'))throw Error('interrupted')
  }
  if(mode==='staged')await assert.rejects(first.save(first.world),/interrupted/)
  else assert.ok((await first.save(first.world)).cleanupPending)
  assert.equal(db.rows.has(id+'/stage'),mode==='staged')
  const other=new b.MemoryStore()
  other.rows=new Map(db.rows)
  const next=new b.Vault(other),before=await next.read(id)
  assert.deepEqual(db.rows,other.rows)
  assert.equal(before.raw,first.raw)
  const writer=await next.takeover(id)
  if(mode!=='equal')b.tick(writer.world)
  const receipt=await writer.save(writer.world)
  assert.equal(receipt.serial,before.serial+1)
  assert.equal(receipt.writes,mode==='deferred'?1:0)
  assert.ok(!other.rows.has(id+'/stage'))
  db.rows=new Map(other.rows)
  const restored=await v.read(id)
  assert.equal(restored.raw,writer.raw)
  assert.equal(await a.encode(await a.decode(writer.raw)),writer.raw)
  assert.deepEqual(a.tick(restored.world),b.tick(writer.world))
  assert.equal(await a.encode(restored.world),await b.encode(writer.world))
  assert.deepEqual(db.rows,other.rows)
  const key=id+'/root/'+receipt.serial%2
  const root=JSON.parse(db.rows.get(key)),previous=JSON.parse(db.rows.get(id+'/root/'+before.serial%2))
  assert.deepEqual(root.refs.slice(1),previous.refs.slice(1))
  db.rows.delete(key)
  assert.equal((await v.read(id)).raw,before.raw)
  return {from:a.label,to:b.label,mode,previous:before.tick,latest:receipt.tick,
    serial:receipt.serial,shared:root.refs.length-1,sha256:sha(writer.raw)}
}
for(const seed of [1,21,53,4294967295]){
  const w=edited(seed,128,3)
  while(w.tick<200)tick(w)
  const raw=await encode(w)
  for(const mode of ['staged','deferred','equal'])for(const [a,b] of [[old,current],[current,old]])
    handoffs.push({seed,...await transfer(a,b,raw,mode)})
}
console.error('PASS E.1 ↔ E.2 handoffs',handoffs.length)

const fixtures=[]
for(const [name,seed,size,count] of [['small',1,128,0],['million',21,1000,0],['edited',21,288,65]]){
  const w=edited(seed,size,count)
  if(name==='small')while(w.tick<200)tick(w)
  const raw=await encode(w)
  if(name==='million')assert.equal(Buffer.byteLength(raw),19949)
  const db=new old.MemoryStore(),v=new old.Vault(db)
  const s=await (await v.preview(raw)).confirm()
  old.tick(s.world)
  await s.save(s.world)
  let deferred
  v.hook=p=>{if(p==='cleanup:before')deferred=new Map(db.rows)}
  old.tick(s.world)
  await s.save(s.world)
  assert.equal(deferred.size,db.rows.size+1)
  old.tick(s.world)
  const target=await old.encode(s.world)
  for(const [path,rows] of [['ordinary',db.rows],['deferred',deferred]])
    fixtures.push({name,seed,size,count,path,id:s.id,rows,target})
}

const now=()=>performance.now()
async function trial(f,engine){
  const {name,path,rows,id,target}=f
  const db=new engine.MemoryStore(),v=new engine.Vault(db)
  if(engine.label===current.label)db.separateReclaim=separate
  db.rows=new Map(rows)
  const writer=await v.takeover(id)
  engine.tick(writer.world)
  const before=db.bytes()
  db.peak=before
  let reads=0,writes=0,replaced=0,deletes=0,attempts=0
  const run=db.run.bind(db)
  db.run=(prefix,write,fn,...args)=>run(prefix,write,m=>{
    const original=new Map(m)
    reads+=db.bytes(m)
    const result=fn(m)
    for(const [k,value] of m)if(original.get(k)!==value)writes+=Buffer.byteLength(k)+Buffer.byteLength(value)
    for(const k of original.keys())if(m.get(k)!==original.get(k)){
      const bytes=Buffer.byteLength(k)+Buffer.byteLength(original.get(k))
      if(m.has(k))replaced+=bytes
      else deletes+=bytes
    }
    return result
  },...args)
  v.hook=p=>{if(p==='stage:before')attempts++}
  let heap=0,rss=0,pause=0,last
  function beat(){
    const at=now(),mem=process.memoryUsage()
    heap=Math.max(heap,mem.heapUsed)
    rss=Math.max(rss,mem.rss)
    pause=Math.max(pause,at-last)
    last=at
  }
  engine.reset?.()
  const interval=setInterval(beat,2)
  const start=last=now()
  const request=writer.save(writer.world),capture=now()-start
  const receipt=await request,ms=now()-start
  clearInterval(interval)
  beat()
  assert.equal(writer.raw,target)
  assert.ok(!receipt.cleanupPending&&attempts===1)
  assert.equal(before+writes-deletes-replaced,db.bytes())
  return {name,path,engine:engine.label,ms,capture,pause,reads,writes,replaced,deletes,heap,rss,
    before,peak:db.peak,after:db.bytes(),retries:attempts-1,target:sha(target)}
}

const samples=[],counts=[]
for(const f of fixtures){
  for(const engine of [old,current])await trial(f,engine)
  global.gc?.()
  for(let pair=1;pair<=6;pair++)for(const engine of pair%2?[old,current]:[current,old])
    samples.push({pair,...await trial(f,engine)})
  console.error('PASS',f.name,f.path)
}
// Count detached reconstructions in a second, untimed pass. Load a
// separate vault module with a test-only wrapper around its decoder.
const hooks=registerHooks({
  load(url,context,next){
    const result=next(url,context)
    if(![old,current].some(e=>url===e.vault+'?count'))return result
    const source=result.source.toString().replace('encode,decode,digest','encode,decode as reconstruct,digest')
    assert.ok(source.includes('decode as reconstruct'))
    return {...result,source:source+`
      export let calls=0
      export function reset(){calls=0}
      function decode(...args){calls++;return reconstruct(...args)}
    `}
  }
})
for(const engine of [old,current]){
  const counted=await import(engine.vault+'?count')
  for(const f of fixtures){
    await trial(f,{...engine,Vault:counted.Vault,reset:counted.reset})
    const {calls}=counted
    assert.equal(calls,engine===current&&f.path==='deferred'?3:1)
    counts.push({name:f.name,path:f.path,engine:engine.label,calls})
  }
}
hooks.deregister()
const summary=counts.map(c=>{
  const group=samples.filter(s=>s.name===c.name&&s.path===c.path&&s.engine===c.engine)
  const metrics={}
  for(const k of ['ms','capture','pause','reads','writes','deletes','peak','heap','rss','retries']){
    const sorted=group.map(s=>s[k]).sort((a,b)=>a-b)
    metrics[k]={p50:(sorted[2]+sorted[3])/2,p95:sorted[5],p99:sorted[5],max:sorted[5]}
  }
  return {...c,metrics}
})
console.log(JSON.stringify({env:{node:process.version,platform:platform(),arch:arch(),cpu:cpus()[0].model,
  parallel:availableParallelism(),maxRSSKiB:process.resourceUsage().maxRSS},
  method:'Six alternating pairs after warmup, memory adapter. UTF-8 keys + values. Pause is maximum 2 ms heartbeat gap including capture and tail. Heap and RSS sampled on beats. Decoder calls counted separately.',
  separate,handoffs,samples,summary,flagged:samples.filter(s=>s.pause>=100)},null,2))
