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
  // Choose by destination and page, never by the attack button. On the way
  // to the northern gate leave the southern passes before turning west.
  // Only change preference at a seam, after a downhill step in the graph.
  const middle=Math.floor(r.height/2)>>5
  const axis=a.travel&&(h.y>>5)>=middle&&(to.y>>5)<middle?'vertical':'horizontal'
  // Apply the same preference to the temporary live-occupancy overlay.
  const near=r.beasts.filter(b=>!b.spawn&&dist(h,b)&&dist(h,b)<=2&&dist(b,to))
  const q=near.length?router.avoid(h,to,near,axis):
    router.step(h,to,v=>dist(v,h)<=1&&!!dist(v,to)&&!!occupant(r,v),axis)
  if(q&&occupant(r,q))return {...a,goal:undefined,travel:undefined}
  return q?{...a,dx:q.x-h.x,dy:q.y-h.y}:a
}
