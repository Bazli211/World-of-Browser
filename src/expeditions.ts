// Only an experimental region can supply the navigation hook. Keep actor
// decisions on the transaction draft, separate from disposable graph caches.
import {dist,ensure,ground,live} from './regions.ts'
import type {Hero,World,Region,Action} from './engine.ts'
import type {XY} from './regions.ts'
import type {routes} from './routes.ts'

export type Router=ReturnType<typeof routes>
export type Trip={region:string,origin:XY,target:XY,phase:'out'|'back',started:number}
const point=({x,y}:XY)=>({x,y})
export function assign(w:World,h:Hero,to:XY){
  const r=w.regions.find(r=>r.id===h.regionId)
  const index=r&&ground(r)
  ensure(w.heroes.includes(h)&&h.mode==='auto'&&!h.trip&&index?.router&&index.same(to,h),'Invalid expedition')
  h.trip={region:h.regionId,origin:point(h),target:point(to),phase:'out',started:w.tick}
}
export function navigate(w:World,r:Region,h:Hero):Action|undefined{
  const t=h.trip
  if(!t||t.region!==r.id)return
  if(t.phase==='out'&&!dist(h,t.target))t.phase='back'
  if(t.phase==='back'&&!dist(h,t.origin)){
    delete h.trip
    return {}
  }
  if(h.move>w.tick)return {attack:true}
  const occupied=new Set(live(r).map(b=>b.y*r.width+b.x))
  const step=ground(r)!.router!.step(h,t.phase==='out'?t.target:t.origin,
    occupied.size?q=>occupied.has(q.y*r.width+q.x):undefined)
  return step?{dx:step.x-h.x,dy:step.y-h.y,attack:true}:{attack:true}
}
