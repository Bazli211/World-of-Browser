import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,tick} from '../src/engine.ts'
import {load,save,slots,decode} from '../src/storage.ts'
import {background} from '../src/world.ts'

import {data} from '../src/regions.ts'
const {width:W,height:H}=data.region
const fresh=()=>createWorld(2026,'Rowan',0,0)
function replace(w,x,y,symbol){
  const row=w.regions[0].terrain[y]
  w.regions[0].terrain[y]=row.slice(0,x)+symbol+row.slice(x+1)
  return w
}
test('Vale saves keep every edge closed, including corners, without changing interior roads',()=>{
  const original=fresh()
  assert.deepEqual(decode(JSON.stringify(original)),original)
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    if(x!==0&&y!==0&&x!==W-1&&y!==H-1)continue
    for(const symbol of [':','=','.',',']){
      const w=replace(structuredClone(original),x,y,symbol)
      assert.throws(()=>decode(JSON.stringify(w)),/Invalid or incompatible world/,symbol+' at '+x+','+y)
    }
  }
  // Blocking terrain remains compatible even if a save has a different rim.
  for(const symbol of ['O','~']){
    const w=replace(fresh(),8,0,symbol)
    assert.deepEqual(decode(JSON.stringify(w)),w)
  }
})
test('a bad rim cannot overwrite a snapshot or hide the last good revision',()=>{
  const db=new Map(),store={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
  const w=fresh()
  save(store,w)
  tick(w,{attack:true})
  save(store,w)
  const before=new Map(db)
  const bad=replace(structuredClone(w),4,H-1,':')
  assert.throws(()=>save(store,bad),/Invalid or incompatible world/)
  assert.deepEqual(db,before)
  db.set(slots[0],JSON.stringify({rev:3,world:JSON.stringify(bad)}))
  assert.deepEqual(load(store).w,w)
  assert.equal(load(store).rev,2)
})
test('both renderers tolerate roads along the entire rim even without the decoder',t=>{
  const previous=globalThis.document
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous})
  const ctx={fillRect(){},fillText(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const w=fresh()
  for(let x=0;x<W;x++){replace(w,x,0,':');replace(w,x,H-1,':')}
  for(let y=0;y<H;y++){replace(w,0,y,':');replace(w,W-1,y,':')}
  const before=structuredClone(w)
  for(const ascii of [false,true]){
    const layer=background(w,ascii)
    assert.deepEqual([layer.width,layer.height],[16*W,16*H])
    assert.deepEqual(w,before)
  }
})
