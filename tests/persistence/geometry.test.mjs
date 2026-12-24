import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const use=name=>import(pathToFileURL(resolve(name)))
// Compare the permanent and current predicates with independent 4-neighbour floods.
const {landscape}=await use('src/landscape.ts')
const {basin}=await use('tests/navigation/fixtures.mjs')
const {ground,landing,fixedLanding,open}=await use('src/regions.ts')
const {closeCrossings}=await use('src/generated.ts')
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {encode,decode} from '../../src/persistence/codec.ts'
test('E2 every static tile and sampled dynamic route across 384 reconstructed closure sets',async()=>{
const results=[]
for(const [seed,width,height] of [[0,128,128],[53,133,157],[91,192,160],[20261225,151,171],[0x80000001,177,189],[0xffffffff,223,159]]){
 const p=landscape(seed,width,height),{r:original,w}=basin(seed,{p,quiet:false})
 const n=width*height,idx=q=>q.x+width*q.y,pos=i=>({x:i%width,y:Math.floor(i/width)})
 const gates=p.sites.filter(s=>['pass','bridge'].includes(s.kind))
 assert.equal(gates.length,6)
 const base=Uint8Array.from({length:n},(_,i)=>+'.:,='.includes(p.read(i%width,Math.floor(i/width))))
 function walk(grid){
   const seen=new Uint8Array(n),todo=new Uint32Array(n)
   todo[0]=idx(p.entry);seen[todo[0]]=1
   for(let j=0,k=1;j<k;j++)for(const d of [-1,1,width,-width]){
     const next=todo[j]+d
     if(!seen[next]&&grid[next]){seen[next]=1;todo[k++]=next}
   }
   return seen
 }
 const permanent=walk(base)
 let probes=0,cuts=0,blocked=0,pockets=0,all=0
 for(let i=0;i<64;i++){
   const mask=i^(i>>1),closed=gates.filter((s,j)=>mask&(1<<j))
   closeCrossings(w,original,closed.map(s=>s.id))
   const copy=await decode(await encode(w)),r=copy.regions[1]
   assert.equal(JSON.stringify(copy),JSON.stringify(w))
   ground(r).router.evict()
   const grid=base.slice()
   for(const s of closed)for(const dx of [-1,0,1])grid[idx(s)+dx]=0
   const current=walk(grid)
   const sample=new Set([...p.sites.map(idx),...gates.flatMap(s=>[-2,-1,0,1,2].map(d=>d+idx(s)))])
   for(let z=0;z<n;z++){
     if(!grid[z])blocked++
     else if(!permanent[z])pockets++
     else if(!current[z])cuts++
     assert.equal(+fixedLanding(r,pos(z)),grid[z]&permanent[z],'fixed seed '+seed+' mask '+mask+' cell '+z)
     all++
     if(z%211===mask)sample.add(z)
   }
   for(const z of sample){
     assert.equal(+open(r,pos(z)),grid[z])
     assert.equal(+landing(r,pos(z)),current[z],'route seed '+seed+' mask '+mask+' cell '+z)
     probes++
   }
 }
 closeCrossings(w,original,[])
 assert.ok(!original.roadblocks)
 results.push({seed,width,height,closureSets:64,staticChecks:all,dynamicChecks:probes,blocked,pockets,temporarilyCutOff:cuts})
 console.error('pass',seed,all,probes)
}
assert.deepEqual(results,JSON.parse(readFileSync('tests/persistence/frozen/geometry.json')))
})
