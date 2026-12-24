import assert from 'node:assert/strict'
import test from 'node:test'
import {basin} from './world.mjs'
import {rewrite} from './mutate.mjs'
import {encode,decode} from '../../src/persistence/codec.ts'
import {locate,editSurface,surfaceChunk,changes} from '../../src/persistence/surface.ts'
import {closeCrossings} from '../../src/generated.ts'
import {tile,reader,ground,neighbours} from '../../src/regions.ts'

test('E2 address clipping, page seams, 65+ changed chunks, exact rollback to zero changes',async()=>{
  const {w,r,p}=basin(21,1000,1000),before=await encode(w),edits=[]
  assert.deepEqual(locate(r,{x:999,y:999}),{cx:31,cy:31,offset:231})
  for(const x of [999,1000]){
    assert.throws(()=>editSurface(w,r,[{x,y:999,tile:':'}]))
    if(x===1000)assert.throws(()=>locate(r,{x,y:999}))
  }
  for(const x of [31,32,63,64,991,992])for(const y of [31,32,63,64,991,992]){
    if(p.read(x,y)==='.')edits.push({x,y,tile:':'})
  }
  for(let j=0;j<256;j++){
    const x=j%32*32+2,y=(4+(j>>5))*32+9
    if(p.read(x,y)==='.')edits.push({x,y,tile:':'})
  }
  const index=ground(r),time=w.tick
  editSurface(w,r,edits)
  assert.equal(index,ground(r))
  assert.equal(time,w.tick)
  const edited=await encode(w)
  assert.ok(changes(r).length>=3)
  const loaded=await decode(edited),other=loaded.regions[2]
  assert.equal(await encode(loaded),edited)
  for(const q of edits){
    const {cx,cy,offset}=locate(r,q)
    const block=surfaceChunk(other,cx,cy)
    assert.equal(block.bytes[offset],58)
    assert.deepEqual(block.edges,p.chunk(cx,cy).edges)
    assert.equal(tile(other,q),':')
    assert.deepEqual(neighbours(other,q),neighbours(r,q))
  }
  assert.deepEqual(surfaceChunk(other,20,20),p.chunk(20,20))
  editSurface(loaded,other,edits.map(q=>({...q,tile:'.'})))
  assert.equal(await encode(loaded),before)
})

test('E2 reject malformed cells, closure order, padding, stale revision, lost body and unavailable reads',async()=>{
  const {w,r,p}=basin(1,135,129)
  const closed=p.sites.filter(s=>s.kind==='bridge').slice(0,2).map(s=>s.id)
  closeCrossings(w,r,closed)
  const q={x:20,y:4,tile:':'}
  assert.equal(p.read(q.x,q.y),'.')
  assert.throws(()=>editSurface(w,r,[q,{...q,tile:'.'}]),/Conflicting/)
  const prior=r[reader]
  r[reader]=Object.assign((x,y)=>x===21?undefined:prior(x,y),{ground:ground(r)})
  assert.throws(()=>editSurface(w,r,[q,{...q,x:21}]))
  assert.equal(tile(r,q),'.')
  r[reader]=prior
  editSurface(w,r,[q])
  const raw=await encode(w)
  assert.equal(await encode(await decode(raw)),raw)
  for(const change of [
    f=>f.revision++,f=>f.seed++,f=>f.part++,f=>f.region='wob.base:vale',
    f=>f.closed.reverse(),f=>f.closed.push('zzz'),f=>f.closed.push(f.closed[1]),
    f=>f.chunks.push(f.chunks[0]),f=>f.chunks[0].cells.push([148,':']),
    f=>f.chunks[0].cells[0]=[148,'.'],f=>f.chunks[0].cells[0]=[148,'#'],
    f=>f.chunks[0].cells[0]=[325,':'],f=>f.chunks[0].cells[0]=[1024,':'],
    f=>Object.assign(f.chunks[0],{cx:4,cy:4}),f=>f.chunks[0].cells=[]
  ])await assert.rejects(decode(await rewrite(raw,(_w,_m,f)=>change(f))),String(change))
  const stripped=JSON.parse(raw)
  stripped.bodies.pop()
  await assert.rejects(decode(JSON.stringify(stripped)))
  assert.equal(await encode(w),raw)
})
