import {dist,ground,reachable,spec} from './regions.ts'
import type {Region,Beast,Hero} from './engine.ts'
import type {XY} from './regions.ts'

function origin(r:Region,b:Beast){
  const i=r.ranges?.[b.id]
  if(i!==undefined&&!b.boss)return {x:i%r.width,y:Math.floor(i/r.width)}
}
function protectedTile(r:Region,v:XY){
  return spec(r).camps.some(q=>dist(q,v)<=6)||dist(r.pack!.link.entry,v)<=6
}
function pressure(r:Region,heroes:Hero[],home:XY,radius:number){
  return heroes.some(h=>h.mode!=='dormant'&&h.regionId===r.id&&dist(h,home)<=radius)
}
export function roam(r:Region,b:Beast,options:XY[],step:XY|undefined,heroes:Hero[]){
  const home=origin(r,b)
  if(!home||!step)return step
  const cost=(v:XY)=>Math.abs(home.x-v.x)+Math.abs(home.y-v.y)
  const d=dist(b,home)
  // Hunting and combat already took precedence. A displaced creature
  // wanders instead of being funnelled back through an occupied range.
  if(d>8&&pressure(r,heroes,home,24)){
    if(d<=15&&dist(step,home)<d)return
  }else if(d>8){
    if((r.rng>>>16&1)===0)step=ground(r)!.router!.step(b,home)??step
  }else if(d>4&&reachable(r,home,b)){
    const inward=options.filter(q=>cost(q)<cost(b))
    if(inward.length)step=inward[(r.rng>>>8)%inward.length]
  }
  if(!protectedTile(r,step)||protectedTile(r,b))return step
}
export function returnSite(r:Region,b:Beast,free:(q:XY,gap:number)=>boolean,heroes:Hero[]=[]){
  const home=origin(r,b)!
  const sites=ground(r)!.sites!
  const near=(radius:number)=>pressure(r,heroes,home,radius)
  // A covered den can defer once, never starve a slot indefinitely.
  if(near(1)&&r.clock%20<10)return
  // Infer pressure from existing positions and pending lives. No remembered
  // killer, per-seat bonus, auxiliary clock, or additional random draw.
  const depleted=r.beasts.some(t=>{
    const den=origin(r,t)
    return t!==b&&den&&dist(den,home)<=64&&(t.spawn||dist(t,den)>16)
  })
  const spread=near(10)||near(32)&&(depleted||(r.rng>>>16&3)===0)
  for(let j=0;j<32;j++){
    const i=(j+(r.rng>>>8))%121
    const k=Math.imul(r.rng^r.clock^b.id^Math.imul(j+1,0x9e3779b1),0x85ebca6b)>>>0
    const v=spread?{x:home.x+(k%161)-80,y:home.y+((k>>>16)%161)-80}:
      {x:home.x+(i*7%11)-5,y:home.y+(i*3+Math.floor(i/11))%11-5}
    if(spread&&dist(v,home)<40||!free(v,spread?32:7)||!reachable(r,v,home)||protectedTile(r,v))continue
    if(spread&&j<24&&r.beasts.some(t=>!t.spawn&&dist(t,v)<20))continue
    if(sites.some(s=>dist(s,v)<(s.kind==='habitat'?5:7)))continue
    if(r.bolts.some(bolt=>bolt.path.some(t=>!dist(t,v))))continue
    return v
  }
}
