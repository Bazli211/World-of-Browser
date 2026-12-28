import assert from 'node:assert/strict'
import {mkdtemp,readdir,rm,stat} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {switchHero} from '../../src/engine.ts'
import {newMember,record} from '../../src/civ.ts'
import {openVault} from '../../host/large/vault.mjs'
import {client} from '../large/client.mjs'
import {encode,decode} from '../../src/persistence/codec.ts'
import {sharedGame} from '../../host/large/standard.mjs'
const standard=true,strict=true,loops=100
function full(){
  const w=sharedGame(21,128,'encounters',true,1,0)
  for(let i=0;i<5;i++)assert(switchHero(w,{name:'Scout'+i,race:i%2,affinity:i%4},'auto'))
  assert(switchHero(w,{id:1},'auto'))
  for(let i=0;i<2;i++){
    const h=structuredClone(w.heroes[1])
    Object.assign(h,{name:'Captain'+i,id:w.heroes.length+1,faction:i})
    w.heroes.push(h)
    w.civ.members.push(newMember(i))
    record(w,'commission',i,'charter',2,h.id)
  }
  assert.equal(w.heroes.length,12)
  return w
}
await decode(await encode(full()))
const path=await mkdtemp(join(tmpdir(),'frontier-stress-'))
const v=await openVault(path,{create:full,standard,strict}),{room}=v
const clients=[],memory=[],durations=[]
let maxEncoded=0,maxQueued=0,peak=0,maxStaging=0
try{
  for(let n=1;n<=loops;n++){
    const now=n*1000
    for(const i of [1,0]){
      const old=clients[i],c=clients[i]=client(room,i,now,old?.control)
      if(old)assert.throws(()=>old.send(now))
      c.poll(now)
      const input={n:1,ctx:c.state.view.ctx,a:{dx:n%2?1:-1,dy:0,attack:true}}
      c.poll(now+1,{input,order:{seq:n,ctx:c.state.view.ctx,rev:c.state.rev,cmd:'burst@1'}})
    }
    for(let t=0;t<360;t++){
      assert(room.step(now+2+t))
      if(t%10===0||t===359)for(const c of clients)c.poll(now+2+t)
    }
    const start=performance.now()
    assert(await v.save())
    durations.push(performance.now()-start)
    const files=await readdir(path)
    assert.deepEqual(files.sort(),['.owner','generation-0.json','generation-1.json'])
    const bytes=(await Promise.all(files.map(f=>stat(join(path,f))))).map(s=>s.size)
    maxEncoded=Math.max(maxEncoded,...bytes)
    maxStaging=Math.max(maxStaging,bytes[1]+bytes[2]+Math.max(bytes[1],bytes[2]))
    for(const s of room.seats){
      assert(s.history.length<=32&&s.events.length<=64&&!s.head&&!s.parts)
      for(const v of [s.base,s.pending])if(v)assert(Object.keys(v.view.pages).length<=9)
      maxQueued=Math.max(maxQueued,Buffer.byteLength(JSON.stringify(s.pending.packet)))
    }
    peak=Math.max(peak,process.memoryUsage().heapUsed)
    if(n%10===0){
      global.gc?.()
      const {heapUsed,arrayBuffers,rss}=process.memoryUsage()
      memory.push({n,heapUsed,arrayBuffers,rss,disk:bytes[1]+bytes[2]})
    }
  }
  const expected=await encode(room.w)
  await v.close(false)
  const restored=await openVault(path,{standard,strict})
  assert.equal(await encode(restored.room.w),expected)
  await restored.close(false)
  assert.equal(room.w.tick,36000)
  console.log(JSON.stringify({ticks:room.w.tick,rotations:loops,reconnects:loops,roster:12,peak,maxEncoded,maxQueued,maxStaging,memory,
    p95:durations.sort((a,b)=>a-b)[Math.ceil(.95*loops)-1],p50:durations[loops/2-1],p99:durations[Math.ceil(.99*loops)-1],max:durations.at(-1)}))
}finally{await rm(path,{recursive:true,force:true})}
