// Controlled Basin journeys only. The caller has selected a human seat.
// Resolve the request again on every ready move, including after a reload.
import type {Hero,World,Region,Action} from './engine.ts'
import {ground,gates,occupant,dist,reachable} from './regions.ts'

export function steer(w:World,r:Region,h:Hero,a:Action){
  if(h.move>w.tick||a.dx||a.dy||a.prey!==undefined||!a.travel&&!a.goal)return a
  // Small and unmarked default worlds retain their original routes.
  const router=ground(r)?.router
  if(!router||!r.ranges&&r.width<=256)return a
  const to=a.travel?gates(w.regions,r.id).find(t=>t.to===a.travel):a.goal
  if(!to||!dist(h,to)||!reachable(r,to,h))return a
  // Plan to a temporarily occupied destination but stop one tile short.
  // All intermediate tiles still respect live blockers. If every downhill
  // seam is occupied, let the local search try a different open approach.
  // A pursuer can alternate between approaches to the same preferred
  // column. Take the nearest open downhill exit while under pressure.
  const align=(h.x>>5)!==(to.x>>5)||!occupant(r,h,undefined,6)
  const q=router.step(h,to,v=>!!dist(v,to)&&!!occupant(r,v),align)
  if(q&&occupant(r,q))return {...a,goal:undefined,travel:undefined}
  return q?{...a,dx:q.x-h.x,dy:q.y-h.y}:a
}
