// Only tests materialize 32x32 pages. Row-major partial pages retain the full stride.
import assert from 'node:assert/strict'
import {reader} from '../../src/regions.ts'
import {address} from '../../tools/geography.mjs'

export function paged(mode){
  const metrics={reads:0,loads:0,evictions:0,residentPeak:0}
  const sequence=[]
  function attach(r){
    const pages=new Map(),width=Math.ceil(r.width/32),limit=mode==='evict'?1:Infinity
    const rows=r.terrain
    function load(id){
      if(pages.has(id))return pages.get(id)
      const x0=id%width*32,y0=Math.floor(id/width)*32,page=[]
      for(let y=y0;y<Math.min(y0+32,r.height);y++)
        for(let x=x0;x<Math.min(x0+32,r.width);x++)
          page[(y-y0)*32+x-x0]=rows[y][x]
      if(pages.size===limit){
        pages.delete(pages.keys().next().value)
        metrics.evictions++
      }
      pages.set(id,page)
      metrics.loads++
      metrics.residentPeak=Math.max(metrics.residentPeak,pages.size)
      sequence.push(id)
      return page
    }
    const ids=Array.from({length:width*Math.ceil(r.height/32)},(_,i)=>i)
    if(mode==='warm'||mode==='reverse')for(const id of mode==='warm'?ids:ids.reverse())load(id)
    Object.defineProperty(r,reader,{configurable:true,value(x,y){
      const a=address(r,x,y)
      assert.ok(a.u<a.width&&a.v<a.height)
      metrics.reads++
      return load(a.cy*width+a.cx)[a.cell]
    }})
  }
  return {attach,world:w=>w.regions.forEach(attach),metrics,sequence}
}
