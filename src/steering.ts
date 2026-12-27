// Controlled Basin journeys only. The caller has selected a human seat.
// Resolve the request again on every ready move, including after a reload.
import type {Hero,World,Region,Action} from './engine.ts'
import {ground,gates,occupant,dist,reachable,nextStep} from './regions.ts'
import type {XY} from './regions.ts'

const samePage=(a:XY,b:XY)=>(a.x>>5)===(b.x>>5)&&(a.y>>5)===(b.y>>5)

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
  const edge=(n:number)=>(n&31)===0||(n&31)===31
  const exit=edge(h.x)||edge(h.y)?{x:-1,y:-1}:undefined
  const q=near&&near.length?router.avoid(h,to,near,axis,exit):
    router.step(h,to,v=>dist(v,h)<=1&&!!dist(v,to)&&!!occupant(r,v),axis,exit)
  if(q&&occupant(r,q))return {...a,goal:undefined,travel:undefined}
  // On a straight boundary a live opponent can make the next crossing
  // switch to the reverse direction, then back as soon as we step away.
  // Yield only during an exchange already in progress with that blocker.
  // A peaceful walk or an expired cooldown retains the escape route.
  if(q&&exit&&exit.x>=0&&h.cooldown>=w.tick&&samePage(h,q)){
    const dx=h.x-q.x,dy=h.y-q.y
    if((dx&&edge(h.y)||dy&&edge(h.x))&&dx*(to.x-h.x)+dy*(to.y-h.y)>0){
      const front={x:h.x+dx,y:h.y+dy}
      const claim=occupant(r,front)?.assist
      if(claim&&claim.id===h.id&&claim.until>=r.clock&&samePage(front,h))
        return {...a,goal:undefined,travel:undefined}
    }
  }
  // A free landing can be cut off from the rest of its page. Only probe
  // within the two-tile avoidance range of the landing. A distant beast
  // blocking a pass deep in that page must not veto every entrance to it.
  if(q&&exit&&exit.x>=0&&dist(exit,to)){
    const blockers=r.beasts.filter(b=>!b.spawn&&samePage(b,exit)&&dist(b,exit)<=2&&dist(b,to))
    if(blockers.length&&!router.step(exit,to,v=>blockers.some(b=>!dist(b,v)),axis)){
      // Resolve the detour before entering the pocket. Mask that entrance
      // for this search only. A bounded local search may have no answer.
      const alt=nextStep(r,h,to,v=>!dist(v,exit)||!!occupant(r,v))??
        router.avoid(h,to,blockers,axis)
      if(!alt||!dist(alt,exit)||occupant(r,alt))return {...a,goal:undefined,travel:undefined}
      return {...a,dx:alt.x-h.x,dy:alt.y-h.y}
    }
  }
  return q?{...a,dx:q.x-h.x,dy:q.y-h.y}:a
}
