import test from 'node:test'
import assert from 'node:assert/strict'
import {create} from './survey.mjs'
import {decode,encode,digest} from '../../src/persistence/codec.ts'
import {tick,player} from '../../src/engine.ts'
import {ground,dist,reader,landing} from '../../src/regions.ts'
import {closeCrossings} from '../../src/generated.ts'
import {returnSite} from '../../src/patrol.ts'

async function edit(raw,change){
  const packet=JSON.parse(raw),world=JSON.parse(packet.bodies[0])
  change(world,packet.manifest)
  const text=packet.bodies[0]=JSON.stringify(world)
  Object.assign(packet.manifest.files[0],{bytes:Buffer.byteLength(text),hash:await digest(text)})
  packet.checksum=await digest(JSON.stringify(packet.manifest))
  return JSON.stringify(packet)
}
test('Range rules are explicit, restricted to new default worlds and fail closed',async()=>{
  const w=create(1,256,'encounters'),old=create(1,256,'legacy')
  const raw=await encode(w),prior=await encode(old)
  assert.equal(JSON.parse(prior).manifest.ruleset,'Classic')
  assert.equal(await encode(await decode(prior)),prior)
  assert.equal(JSON.parse(raw).manifest.ruleset,'wob.frontier:ranges-1')
  assert(Buffer.byteLength(raw)-Buffer.byteLength(prior)<1024)
  for(const fn of [
    w=>delete w.regions[1].ranges,
    w=>w.regions[1].ranges.pop(),
    w=>w.regions[1].ranges.fill(0),
    w=>w.regions[1].ranges[0]=14+8*256,
    w=>w.regions[0].ranges=w.regions[1].ranges,
    (w,m)=>m.ruleset='Classic'
  ])await assert.rejects(decode(await edit(raw,fn)))
  await assert.rejects(decode(await edit(raw,(w,m)=>m.ruleset='wob.frontier:ranges-2')),{name:'NotSupportedError'})
})
test('Sealed and camped homes defer locally. Clearing space never duplicates a deadline',async()=>{
  const w=create(7,256,'encounters',true),r=w.regions[1],b=r.beasts[0]
  const n=r.ranges[b.id],home={x:n%256,y:n>>8}
  const guest=w.heroes[3],inputs=new Map([[4,{}]])
  Object.assign(guest,home,{regionId:r.id})
  Object.assign(b,{spawn:r.clock+1,hp:0})
  assert.equal(returnSite(r,b,()=>false),undefined)
  tick(w,{},inputs)
  assert.equal(b.spawn,r.clock+10)
  Object.assign(guest,r.pack.link.entry)
  const due=b.spawn
  while(r.clock<due)tick(w,{},inputs)
  assert(!b.spawn&&b.hp>0&&dist(home,b)<=5&&dist(guest,b)>6&&landing(r,b))
  const original=b.hp
  tick(w,{},inputs)
  assert.equal(b.hp,original)
  assert.equal(player(w).kills+guest.kills,0)
})
test('Closed crossings and interrupted reads preserve anchors, RNG and deterministic recovery',async()=>{
  const w=create(1,256,'encounters'),r=w.regions[1]
  closeCrossings(w,r,ground(r).crossings.filter(s=>s.kind==='bridge').map(s=>s.id))
  const before=await encode(w),copy=await decode(before)
  const source=r[reader]
  while(w.tick<10){tick(w,{travel:r.id});tick(copy,{travel:r.id})}
  r[reader]=Object.assign(()=>undefined,{ground:source.ground})
  const at=JSON.stringify(w)
  assert.throws(()=>tick(w,{travel:r.id}),/unavailable/)
  assert.equal(JSON.stringify(w),at)
  r[reader]=source
  for(let i=0;i<600;i++){
    const input={travel:r.id,attack:true}
    assert.deepEqual(tick(w,input),tick(copy,input))
  }
  assert.equal(await encode(w),await encode(copy))
})
