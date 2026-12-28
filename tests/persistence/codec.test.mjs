import {legacy as asOld,historical} from '../forge/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {basin} from './world.mjs'
import {rewrite} from './mutate.mjs'
import {encode,decode} from '../../src/persistence/codec.ts'
import {ground,reader} from '../../src/regions.ts'
import {tick} from '../../src/engine.ts'
import {decode as classic} from '../../src/storage.ts'

test('E1 frozen v1 fixture and independently reconstructed mixed regions',async()=>{
  const frozen=readFileSync('tests/persistence/frozen/basin-v1.json','utf8')
  assert.equal(historical(await encode(await decode(frozen))),frozen)
  assert.throws(()=>classic(frozen))
  for(const [seed,width,height] of [[0,128,128],[4294967295,173,193],[21,1000,1000]]){
    const {w,p,r}=basin(seed,width,height)
    const raw=await encode(w),progress=[]
    const copy=await decode(raw,{progress:(a,b)=>progress.push([a,b])})
    assert.equal(JSON.stringify(copy),JSON.stringify(w))
    assert.equal(await encode(copy),raw)
    assert.notEqual(copy.heroes[0],w.heroes[0])
    assert.notEqual(ground(copy.regions[2]),ground(r))
    const total=2*Math.ceil(width/32)*Math.ceil(height/32)
    assert.deepEqual(progress[0],[0,total])
    assert.deepEqual(progress.at(-1),[total,total])
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)
      assert.equal(copy.regions[2][reader](x,y),p.read(x,y))
  }
})
test('E1 reject missing content, version drift and damaged geography without touching a live reader',async()=>{
  const {w,r}=basin()
  const before=JSON.stringify(w),source=r[reader],raw=await encode(w)
  for(const mutate of [
    (v,m)=>m.pop(),(v,m)=>m[2].width++,(v,m)=>m[2].height=2**32,
    (v,m)=>m[2].version++,(v,m)=>m[2].generator='other',
    (v,m)=>m[2].entry.x++,(v,m)=>m[2].sites.push(m[2].sites[0]),
    (v,m)=>m[2].habitats[0].capacity++,v=>v.regions[2].pack.link.exit.x++,
    v=>v.regions.splice(1,1),v=>v.regions[2].terrain.push('...'),
    v=>v.regions[2].pack.script='run',v=>v.content.pop(),
    v=>v.worldId='world-999',v=>v.tick++,v=>v.regions[2].pack.version++
  ])await assert.rejects(decode(await rewrite(raw,mutate)),String(mutate))
  const controller=new AbortController()
  await assert.rejects(decode(raw,{signal:controller.signal,progress:()=>controller.abort()}),/abort/i)
  const obj=JSON.parse(raw)
  obj.bodies.reverse()
  await assert.rejects(decode(JSON.stringify(obj)))
  assert.equal(JSON.stringify(w),before)
  assert.equal(r[reader],source)
  tick(w)
  assert.equal(w.tick,1)
})

test('E5 never invent missing history, revive removed sites or accept an unreachable objective',async()=>{
  const {w,r}=basin()
  while(w.tick<200)tick(w)
  const raw=await encode(w)
  await assert.rejects(decode(await rewrite(raw,v=>v.heroes[0].exploration.stays=[])),/history/)
  await assert.rejects(decode(await rewrite(raw,(_,maps)=>maps[2].objective={x:0,y:0})),/objective/)
  await assert.rejects(decode(await rewrite(raw,v=>v.regions[2].pack.region.species.push({
    id:'wob.frontier:spire',name:'Bunny',hp:20,damage:1,speed:10,xp:1,glyph:'b',sprite:0
  }))),/landmark/)
  ground(r).sites.pop()
  await assert.rejects(encode(w),/site catalogue/)
})
