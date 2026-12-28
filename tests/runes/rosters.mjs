// R1 controls. Run with --expose-gc. Each process measures one fixed size and roster.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const [root,s,n,mode]=process.argv.slice(2)
const {engine,sha}=await import(pathToFileURL(resolve(root,'tests/forge/control.mjs')))
const e=await engine(root),size=+s,roster=+n
const draft=e.prepareFrontier(21,size,'Rowan',0,0,false,'encounters',mode==='strict')
while(!draft.stage.slice()){}
const w=draft.finish()
if(roster>4){
 for(let i=0;i<6;i++)assert(e.switchHero(w,{name:'Alex'+i,race:i%2,affinity:0},'auto'))
 assert(e.switchHero(w,{id:1},'auto'))
}
while(w.heroes.length<roster&&w.tick<12000)e.tick(w,{})
assert.equal(w.heroes.length,roster)
const raw=await e.encode(w)
assert.equal(await e.encode(await e.decode(raw)),raw)
const start=w.tick
const times=[],keep=[]
for(let i=-1;i<3;i++){
 const world=await e.decode(raw)
 for(let j=0;j<400;j++){
  const a=performance.now();e.tick(world,{});const ms=performance.now()-a
  if(j>=100&&i!==-1)times.push(ms)
 }
 assert.equal(world.heroes.length,roster)
 keep.push(sha(await e.encode(world)))
}
assert.equal(new Set(keep).size,1)
times.sort((a,b)=>a-b)
const pct=p=>times[Math.ceil(p*times.length)-1]
const heap=()=>{global.gc();return process.memoryUsage().heapUsed}
const copies=[],before=heap()
for(let i=0;i<32;i++)copies.push(structuredClone(w.heroes))
const bytesPerRoster=(heap()-before)/copies.length
assert.equal(copies.at(-1).length,roster)
console.log(JSON.stringify({mode,seed:21,size,roster,start,bytesPerRoster,heroJSON:Buffer.byteLength(JSON.stringify(w.heroes)),saveBytes:Buffer.byteLength(raw),startHash:sha(raw),endHash:keep[0],timingMs:{n:times.length,p50:pct(.5),p95:pct(.95),p99:pct(.99),max:times.at(-1)}}))
