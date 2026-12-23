// Controlled workload. Compare every placement, clock, effect and RNG state
// against the first corrected run. Check membership with a separate full BFS.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createWorld,tick} from '../../src/engine.ts'
import {reader} from '../../src/regions.ts'
import {plan,backing} from '../../tools/f05c/region.mjs'
import {prepare,finish,oracle} from './fixtures.mjs'

const rows=[]
for(const seed of [7,21,42,31,47,83])for(const n of [64,256,1000]){
  const p=plan(seed,n),ids=oracle(p)
  const m=Math.ceil(n/32),pages=Array.from({length:m*m},(_,i)=>i)
  const row={seed,n,modes:[]}
  let control
  for(const mode of ['cold','warm','reverse','evict']){
    const w=createWorld(seed,'Ira',0,0),r=w.regions[0]
    const {read,stats}=backing(p,mode==='evict'?1:Infinity)
    const order=mode==='reverse'?pages.toReversed():pages
    if(mode==='warm'||mode==='reverse')for(const i of order)read(i%m*32,Math.floor(i/m)*32)
    const index=finish(prepare(p,'sparse',order,read))
    for(const h of w.heroes.slice(1))h.mode='dormant'
    Object.assign(w.heroes[0],{x:16,y:8})
    Object.assign(r,{width:n,height:n,terrain:[]})
    r[reader]=Object.assign(read,{ground:index})
    const trace=[],hash=createHash('sha256')
    let placed=0,maxReads=0
    for(let t=1;t<=599;t++){
      for(const b of r.beasts)Object.assign(b,{spawn:r.clock+1,hp:0})
      const before=stats.reads
      const fx=tick(w)
      maxReads=Math.max(maxReads,stats.reads-before)
      for(const b of r.beasts){
        if(b.spawn||ids[b.y*n+b.x]!==ids[8*n+1])assert.fail(JSON.stringify({seed,n,mode,t,b}))
        placed++
      }
      const data=JSON.stringify([w,fx])
      if(control&&control[t-1]!==data)assert.fail(JSON.stringify({seed,n,mode,t,expected:control[t-1],actual:data}))
      if(!control)trace.push(data)
      hash.update(data)
    }
    control??=trace
    assert.equal(placed,9584)
    row.modes.push({mode,placed,finalRng:r.rng,digest:hash.digest('hex'),maxReads,...stats})
  }
  rows.push(row)
  console.error('PASS',seed,n,'x4',row.modes[0].digest.slice(0,12))
}
console.log(JSON.stringify(rows,null,2))
