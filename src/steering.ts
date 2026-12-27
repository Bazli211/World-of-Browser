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
  if(!to||!dist(h,to))return a
  // A disconnected request must not fall through to local pursuit.
  if(!reachable(r,to,h))return {...a,goal:undefined,travel:undefined}
  // A first-level traveller returning to the gate takes the north/south
  // approach, away from the southern bottleneck. A promotion can happen
  // just once. Pressing and releasing attack can never toggle this choice.
  const cautious=h.level===1
  const axis=a.travel&&cautious?'vertical':'horizontal'
  // Give starters extra room around a pursuit. Once trained, follow the
  // selected crossing around immediate occupants without redrawing the
  // whole approach for every beast two tiles away. Neither may walk
  // through an occupied tile, even when that tile is the destination.
  const near=cautious&&r.beasts.filter(b=>!b.spawn&&dist(h,b)&&dist(h,b)<=2&&dist(b,to))
  const q=near&&near.length?router.avoid(h,to,near,axis):
    router.step(h,to,v=>dist(v,h)<=1&&!!dist(v,to)&&!!occupant(r,v),axis)
  // A free landing can lead straight back out of a pocket. Before crossing,
  // require an onward step with the same occupancy rule as on the next tick.
  // If it fails, use the local search on this side of the boundary too.
  if(q&&dist(q,to)&&((q.x>>5)!==(h.x>>5)||(q.y>>5)!==(h.y>>5))){
    if(occupant(r,q,undefined,1)&&!router.step(q,to,
      v=>dist(v,q)<=1&&!!dist(v,to)&&!!occupant(r,v),axis))return a
  }
  if(q&&occupant(r,q))return {...a,goal:undefined,travel:undefined}
  return q?{...a,dx:q.x-h.x,dy:q.y-h.y}:a
}
