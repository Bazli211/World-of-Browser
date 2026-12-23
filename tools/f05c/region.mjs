// Versioned synthetic benchmark terrain, never registered as a playable pack.
// Shared world coordinates define the roads, river and both sides of each seam.
import assert from 'node:assert/strict'
import {address} from '../geography.mjs'
export const version=1
export function plan(seed,n){
  assert.ok(Number.isInteger(n)&&n>=64&&n<=1000)
  assert.ok(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff)
  const mid=Math.floor(n/2)
  const bridges=[8,mid,n-9]
  const sites=[
    ['west gate',1,8],['east gate',n-2,n-9],
    ['camp',8,mid],['ore',n-9,mid],['watch',n-9,8],
    ...bridges.map(y=>['bridge',mid,y])]
  return {id:'test.area:river',width:n,height:n,seed,version,mid,bridges,sites}
}
function mix(i){
  i=Math.imul(i^(i>>>16),0x7feb352d)
  i=Math.imul(i^(i>>>15),0x846ca68b)
  return (i^(i>>>16))>>>0
}
export function cell(p,x,y){
  const end=p.width-1
  if(x===0||y===0||x===end||y===end)return '#'
  const across=p.bridges.includes(y)
  if(x===p.mid)return across?'=':'~'
  if(across||x===8||x===end-8)return ':'
  const noise=mix(p.seed^Math.imul(x,1009)^Math.imul(y,1000003)^p.version)%100
  return noise<10?'#':noise<14?'O':noise<45?',':'.'
}
export function page(p,cx,cy){
  const a=address(p,cx*32,cy*32)
  const data=new Uint8Array(1024)
  for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++)
    data[y*32+x]=cell(p,cx*32+x,cy*32+y).charCodeAt(0)
  return data
}
export function backing(p,limit){
  const pages=new Map(),stats={loads:0,reads:0,peak:0,evictions:0}
  function read(x,y){
    const a=address(p,x,y),key=a.cy*32+a.cx
    let data=pages.get(key)
    if(!data){
      if(pages.size>=limit){pages.delete(pages.keys().next().value);stats.evictions++}
      data=page(p,a.cx,a.cy)
      pages.set(key,data)
      stats.loads++;stats.peak=Math.max(stats.peak,pages.size)
    }
    stats.reads++
    return String.fromCharCode(data[a.cell])
  }
  return {read,stats}
}
