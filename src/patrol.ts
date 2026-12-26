import {dist,ground,reachable,spec} from './regions.ts'
import type {Region,Beast} from './engine.ts'
import type {XY} from './regions.ts'

function origin(r:Region,b:Beast){
  const i=r.ranges?.[b.id]
  if(i!==undefined&&!b.boss)return {x:i%r.width,y:Math.floor(i/r.width)}
}
function protectedTile(r:Region,v:XY){
  return spec(r).camps.some(q=>dist(q,v)<=6)||dist(r.pack!.link.entry,v)<=6
}
export function roam(r:Region,b:Beast,options:XY[],step:XY|undefined){
  const home=origin(r,b)
  if(!home||!step)return step
  const cost=(v:XY)=>Math.abs(home.x-v.x)+Math.abs(home.y-v.y)
  if(dist(b,home)>4&&reachable(r,home,b)){
    const inward=options.filter(q=>cost(q)<cost(b))
    if(inward.length)step=inward[(r.rng>>>8)%inward.length]
  }
  if(!protectedTile(r,step)||protectedTile(r,b))return step
}
export function returnSite(r:Region,b:Beast,free:(q:XY,gap:number)=>boolean){
  const home=origin(r,b)!
  const sites=ground(r)!.sites!
  for(let j=0;j<32;j++){
    const i=(j+(r.rng>>>8))%121
    const v={x:home.x+(i*7%11)-5,y:home.y+(i*3+Math.floor(i/11))%11-5}
    if(!free(v,7)||!reachable(r,v,home)||protectedTile(r,v))continue
    if(sites.some(s=>dist(s,v)<(s.kind==='habitat'?5:7)))continue
    if(r.bolts.some(bolt=>bolt.path.some(t=>!dist(t,v))))continue
    return v
  }
}
