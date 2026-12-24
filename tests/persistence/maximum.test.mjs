import test from 'node:test'
import assert from 'node:assert/strict'
import {basin} from './world.mjs'
import {encode,decode,lengthOf} from '../../src/persistence/codec.ts'
import {editSurface} from '../../src/persistence/surface.ts'
import {gates} from '../../src/regions.ts'

// A real, exceptionally dense surface. No padding field, unused record or
// relaxation of a pack limit is needed to reach the combined byte budget.
test('E5 portable round trip exactly at 4,096,000 UTF-8 body bytes, reject one byte more',async()=>{
  const {w,p,r}=basin(21,1000,1000)
  const protectedSites=[...p.sites,...gates(w.regions,r.id)]
  const size=raw=>JSON.parse(raw).manifest.files.reduce((n,f)=>n+f.bytes,0)
  const limit=4096000
  let cells=0,bytes=size(await encode(w))
  for(let cy=0;cy<32&&bytes<limit-15000;cy++){
    let edits=[]
    for(let cx=0;cx<32;cx++)for(let offset=0;offset<1024;offset++){
      const x=cx*32+offset%32,y=cy*32+(offset>>5)
      if(x>=999||y>=999||p.read(x,y)!=='.'||protectedSites.some(q=>q.y===y&&Math.abs(q.x-x)<=1))continue
      edits.push({x,y,tile:':'})
    }
    while(edits.length&&bytes<limit-15000){
      // At most 11 bytes per cell plus the bounded chunk headers.
      const take=Math.max(1,Math.floor((limit-bytes-4096)/11))
      const group=edits.splice(0,take)
      cells+=group.length
      editSurface(w,r,group)
      bytes=size(await encode(w))
    }
  }
  assert.ok(bytes<=limit&&bytes>=limit-15000)
  // Legitimate bounded news items provide the final exact byte alignment.
  let remaining=limit-bytes
  const overhead=lengthOf(JSON.stringify({time:0,msg:''}))+1
  while(remaining>0){
    const next=Math.min(overhead+200,remaining)
    const count=remaining-next>0&&remaining-next<overhead?next-overhead:next
    w.news.unshift({time:0,msg:'x'.repeat(count-overhead)})
    remaining-=count
  }
  assert.ok(w.news.length<=80)
  const started=performance.now(),saving=encode(w),captureMs=performance.now()-started
  const raw=await saving
  assert.equal(size(raw),limit)
  const then=performance.now(),copy=await decode(raw),restoreMs=performance.now()-then
  assert.equal(await encode(copy),raw)
  // Replace one ASCII character with a two-byte UTF-8 letter.
  w.news[1].msg='é'+w.news[1].msg.slice(1)
  await assert.rejects(encode(w),/budget/)
  console.log('E5_LIMIT',JSON.stringify({cells,bytes,bodyBytes:limit,fileBytes:lengthOf(raw),captureMs,restoreMs}))
})
