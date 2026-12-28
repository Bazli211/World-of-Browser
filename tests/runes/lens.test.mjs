import {test} from 'node:test'
import assert from 'node:assert/strict'
import {panelFor} from '../../src/runepanel.ts'
import {book,origins} from '../../src/runes.ts'
import {aimFor} from '../../src/aim.ts'
import {entry} from '../../host/large/entry.mjs'
import {start} from './world.mjs'
import {tick} from '../../src/engine.ts'
import {encode} from '../../src/persistence/codec.ts'
test('G | Read-only previews, channel errors and appearance-independent paths',async()=>{
 const lens=panelFor(book,origins,aimFor)
 for(const i of [0,1]){
  const w=start(i),b=start(i),h=w.heroes[0],r=w.regions[0]
  for(const n of lens.list(h)){
   assert(!lens.tree(h,n.id).includes(origins[1-i].name))
   if(n.cost){
    const p=lens.preview(r,h,h,n,undefined,0)
    assert.equal(!!p.issue,n.op==='detonate')
    assert.match(lens.reason({...h,soul:{...h.soul,channel:n.cost-5}},n,0),/Need 5/)
   }
  }
  const pen=new Proxy({},{get:()=>()=>{}})
  for(let k=0;k<300;k++){
   const input={burst:k%30===0,aim:{dir:1},attack:true}
   lens.draw(pen,{x:0,y:0,size:k%2?24:16},r.residue,h.soul.pending?.cells||[],r.clock,k*100,k%3)
   assert.deepEqual(tick(w,input),tick(b,input))
  }
  assert.equal(await encode(w),await encode(b))
 }
 assert.match(entry('wob-coop-7'),/Reverse · R/)
 assert(!entry('wob-coop-6').includes('Reignite'))
})
