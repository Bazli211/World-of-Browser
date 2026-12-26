// Run sequentially on an idle host. Do not pool different layouts or trial orders.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
import {propose} from '../../src/encounters.ts'
import {landscape} from '../../src/landscape.ts'

const now=()=>performance.now(),report=(k,v)=>console.log('G2_'+k,JSON.stringify(v))
function stats(a){
  const v=a.slice().sort((x,y)=>x-y),p=t=>v[Math.ceil(v.length*t)-1]
  return {n:a.length,median:p(.5),p95:p(.95),p99:p(.99),max:v.at(-1)}
}
async function engine(root){
  const from=f=>import(pathToFileURL(resolve(root,f)))
  return Object.assign({},...await Promise.all(['host/large/standard.mjs','src/engine.ts','src/civ.ts',
    'host/large/room.mjs','tests/large/client.mjs','src/regions.ts','src/persistence/codec.ts'].map(from)))
}
const versions=[await engine(process.env.WOB_RC1||'.rc1'),await engine('.')]
const memory=()=>{global.gc();const {heapUsed,external,arrayBuffers}=process.memoryUsage();return {heapUsed,external,arrayBuffers}}
async function measure(e,version,size,trial){
  const creation=[],finish=[],plan=[],save=[],normal=[],day=[],battle=[],pair=[],wire=[0,0]
  const before=memory()
  for(let seed=1;seed<=8;seed++){
    const t=now(),w=e.sharedGame(seed,size)
    creation.push(now()-t)
    if(version){
      const original=e.sharedGame(seed,size,'legacy'),r=original.regions[1]
      const p=landscape(seed,size,size)
      for(let n=0;n<4;n++){
        const start=now(),draft=propose(original,r,p,size===1000)
        plan.push(now()-start)
        assert(draft)
      }
    }
    const start=now(),raw=await e.encode(w)
    save.push(now()-start)
    finish.push(Buffer.byteLength(raw))
  }
  const solo=e.sharedGame(1,size)
  for(let i=0;i<3600;i++){
    const t=now()
    e.tick(solo,{travel:solo.regions[1].id})
    const samples=solo.tick%e.DAY===0?day:normal
    samples.push(now()-t)
  }
  // Equal starting positions for a two-seat fight at a northern crossing.
  const w=e.sharedGame(1,size),r=w.regions[1],p=e.ground(r).sites.find(q=>q.id.endsWith(':bridge-0'))
  const {arrive}=await import(pathToFileURL(resolve(version?'.':process.env.WOB_RC1||'.rc1','src/exploration.ts')))
  for(const i of [0,3]){
    const h=w.heroes[i]
    Object.assign(h,{x:p.x+(i?1:0),y:p.y,regionId:r.id})
    h.visits++;arrive(w,h)
  }
  const offsets=[2,3,4,5,-1,-2,-3,-4]
  for(const [i,x] of offsets.entries()){
    assert(e.landing(r,{x:p.x+x,y:p.y}))
    Object.assign(r.beasts[i],{x:p.x+x,y:p.y})
  }
  const room=new e.Room(w,undefined,true),clients=[0,1].map(i=>e.client(room,i))
  for(const c of clients)c.poll(0)
  for(let t=1;t<=600;t++){
    const at=t*100
    for(const c of clients)c.poll(at,{input:{n:t,ctx:c.state.view.ctx,a:{dx:0,dy:0,attack:true}}})
    const start=now()
    assert(room.step(at))
    const ms=now()-start
    if(t<=60)battle.push(ms)
    for(const [i,c] of clients.entries()){
      const packet=c.send(at+1)
      wire[i]+=gzipSync(JSON.stringify(packet)).length
      c.accept(packet)
    }
    pair.push(now()-start)
  }
  report('PROFILE',{trial,version:version?'candidate':'rc1',size,creation,placement:plan.length?stats(plan):null,
    save,bytes:finish,normal:stats(normal),day,battle:stats(battle),pair:stats(pair),wire,before,after:memory()})
}
for(const size of [256,1000]){
  for(let trial=0;trial<=3;trial++)for(const v of trial%2?[0,1]:[1,0])await measure(versions[v],v,size,trial)
  report('TEARDOWN',{size,after:memory()})
}
// Measure only the extra retained record, separate from transient plans, world
// objects, terrain caches and V8 code. Collect a reference array before sampling.
const homes=versions[1].sharedGame(1,256).regions[1].ranges
const copies=new Array(8192).fill(null),base=memory()
for(let i=0;i<copies.length;i++)copies[i]={ranges:homes.slice()}
const end=memory()
report('RECORD',{base,end,n:copies.length,heapEach:(end.heapUsed-base.heapUsed)/copies.length,jsonBytes:Buffer.byteLength(JSON.stringify(copies[0]))})
