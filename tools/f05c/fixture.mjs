import assert from 'node:assert/strict'
import {expanded} from '../../tests/world-chain.mjs'
import {tick,player,switchHero} from '../../src/engine.ts'
import {reader} from '../../src/regions.ts'
import {decode} from '../../src/storage.ts'
import {address} from '../geography.mjs'

export const modes=['warm','cold','reverse','evict']
export const scenarios=['four','ten','twoSeats']
export function fixture(seed,name){
  const w=expanded(seed,true)
  if(name!=='four')for(let i=0;i<6;i++)
    assert.ok(switchHero(w,{name:'Reed'+i,race:i%2,affinity:i%4},'auto'))
  assert.equal(w.heroes.length,name==='four'?4:10)
  return decode(JSON.stringify(w))
}
export function actions(w,name){
  if(name!=='twoSeats')return [{},new Map()]
  const t=w.tick
  function choose(h,offset){
    const r=w.regions.find(r=>r.id===h.regionId)
    const dst=w.regions[(Math.floor(t/173)+offset)%8]
    const cmd=dst===r?{prey:(t+offset)%r.beasts.length}:{travel:dst.id}
    return {...cmd,attack:true,burst:t%11===0}
  }
  return [choose(player(w),0),new Map([[1,choose(w.heroes[0],3)]])]
}
export function start(seed,name){
  const w=fixture(seed,name)
  for(let i=0;i<600;i++)tick(w,...actions(w,name))
  return w
}

// One test cache per world. Authored cell data stays immutable. Evict uses
// one page globally, including when switching between small regions.
export function cache(w,mode){
  const pages=new Map()
  const stats={reads:0,preloads:0,loads:0,evictions:0,peakPages:0}
  const preload=[]
  for(const [idx,r] of w.regions.entries()){
    const rows=r.terrain
    function get(cx,cy,initial=false){
      const id=idx*1024+cy*32+cx
      let p=pages.get(id)
      if(p)return p
      p=[]
      for(let y=cy*32;y<Math.min(cy*32+32,r.height);y++)
        for(let x=cx*32;x<Math.min(cx*32+32,r.width);x++)p[(y%32)*32+x%32]=rows[y][x]
      if(mode==='evict'&&pages.size){pages.clear();stats.evictions++}
      pages.set(id,p)
      stats[initial?'preloads':'loads']++
      stats.peakPages=Math.max(stats.peakPages,pages.size)
      return p
    }
    for(let cy=0;cy*32<r.height;cy++)for(let cx=0;cx*32<r.width;cx++)
      preload.push(()=>get(cx,cy,true))
    Object.defineProperty(r,reader,{configurable:true,value(x,y){
      stats.reads++
      const a=address(r,x,y)
      return get(a.cx,a.cy)[a.cell]
    }})
  }
  if(mode==='reverse')preload.reverse()
  if(mode==='warm'||mode==='reverse')for(const init of preload)init()
  return stats
}
