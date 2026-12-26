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
  const q=router.step(h,to,v=>!!occupant(r,v),true)
  return q?{...a,dx:q.x-h.x,dy:q.y-h.y}:a
}
