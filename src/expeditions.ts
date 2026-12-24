// Only an experimental region can supply the navigation hook. Keep actor
// decisions on the transaction draft, separate from disposable graph caches.
import {camp,dist,ensure,ground,live} from './regions.ts'
import {maxHP} from './engine.ts'
import type {Hero,World,Region,Action} from './engine.ts'
import type {XY} from './regions.ts'
import type {routes} from './routes.ts'

export type Router=ReturnType<typeof routes>
export type Trip={
  region:string,origin:XY,target:XY,phase:'out'|'back',started:number,
  purpose:string,reason:string,previous:XY,progress:number,moves:number,arrived:number
}
const point=({x,y}:XY)=>({x,y})
export function assign(w:World,h:Hero,to:XY,purpose='assigned'){
  const r=w.regions.find(r=>r.id===h.regionId)
  const index=r&&ground(r)
  ensure(w.heroes.includes(h)&&h.mode==='auto'&&!h.trip&&index?.router&&index.same(to,h),'Invalid expedition')
  h.trip={region:h.regionId,origin:point(h),target:point(to),phase:'out',started:w.tick,
    purpose,reason:'',previous:point(h),progress:w.tick,moves:0,arrived:0}
}
export function cancelTrip(w:World,h:Hero,reason:string){
  if(!h.trip)return
  h.trip.reason=reason
  delete h.trip
  h.nextTrip=w.tick
}
export function navigate(w:World,r:Region,h:Hero):Action|undefined{
  const index=ground(r)!
  if(!h.trip&&!h.journey&&w.tick<h.nextTrip&&index.objective&&index.same(index.objective,h))
    assign(w,h,index.objective)
  const t=h.trip
  if(!t)return
  if(t.region!==r.id){cancelTrip(w,h,'left region');return}
  if(dist(h,t.previous)){
    t.previous=point(h);t.progress=w.tick;t.moves++
  }
  // Review the active purpose before picking another region. A scheduled
  // review alone can never preempt a crossing that is making progress.
  const retreat=h.hp<maxHP(h)*(h.persona==='Warden'?.50:h.persona==='Hunter'?.23:.32)
  const duty=w.civ.crises.some(c=>c.id===h.id||c.king===h.id)
  if(retreat&&t.reason!=='retreat'){
    t.reason='retreat';t.origin=point(camp(r,h.homeCamp));t.phase='back'
  }else if(t.phase==='out'){
    if(duty)t.reason='crown duty'
    else if(!index.same(t.target,h))t.reason='unreachable'
    else if(!dist(h,t.target))t.arrived=w.tick
    if(t.arrived||t.reason)t.phase='back'
  }
  if(t.phase==='back'&&!dist(h,t.origin)){
    cancelTrip(w,h,t.reason||'returned')
    return {}
  }
  if(h.move>w.tick)return {attack:true}
  const occupied=new Set(live(r).map(b=>b.y*r.width+b.x))
  const step=index.router!.step(h,t.phase==='out'?t.target:t.origin,
    occupied.size?q=>occupied.has(q.y*r.width+q.x):undefined)
  return step?{dx:step.x-h.x,dy:step.y-h.y,attack:true}:{attack:true}
}
