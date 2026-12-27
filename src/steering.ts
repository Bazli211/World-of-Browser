// Controlled Basin journeys only. The caller has selected a human seat.
// Resolve the request again on every ready move, including after a reload.
import type {Hero,World,Region,Action} from './engine.ts'
import {ground,gates,occupant,dist,reachable,nextStep} from './regions.ts'
import type {XY} from './regions.ts'

const samePage=(a:XY,b:XY)=>(a.x>>5)===(b.x>>5)&&(a.y>>5)===(b.y>>5)

export function steer(w:World,r:Region,h:Hero,a:Action){
  if(h.move>w.tick||a.dx||a.dy||a.prey!==undefined||!a.travel&&!a.goal)return a
  const index=ground(r)
  if(!index?.router)return a
  const router=index.router
  const small=r.width===128&&r.height===128&&r.id==='wob.frontier:basin'
  if(!small&&!r.ranges&&r.width<=256)return a
  const to=a.travel?gates(w.regions,r.id).find(t=>t.to===a.travel):a.goal
  if(!to||!dist(h,to))return a
  // A disconnected request must not fall through to local pursuit.
  if(!reachable(r,to,h))return {...a,goal:undefined,travel:undefined}
  if(small){
    // The three crossing tiles and two approaches on each side share a
    // single lane. Outside pursuit range a wanderer can step off that lane
    // and immediately return. Avoid that opening while it is one step away.
    const risk=new Set<number>()
    const blocked:XY[]=[]
    for(const c of index.crossings??[]){
      // When clicking past a crossing on its own row, a short local
      // search can end inside the throat. Try a different crossing before
      // entering. Never close a bridge the player actually asked to visit.
      const beyond=a.goal&&to.y===c.y&&Math.abs(to.x-c.x)>1&&(h.x-c.x)*(to.x-c.x)<0
      for(const b of r.beasts){
        if(b.spawn||Math.abs(b.x-c.x)>3)continue
        const nearby=Math.abs(b.y-c.y)===1&&dist(h,b)>6
        if(nearby)risk.add(c.y*r.width+b.x)
        if(beyond&&(nearby||b.y===c.y)&&h.x!==b.x&&(h.x-b.x)*(to.x-b.x)<=0&&!blocked.includes(c))
          blocked.push(c)
      }
    }
    if(blocked.length){
      for(const b of r.beasts)if(!b.spawn&&dist(h,b)&&dist(b,to))blocked.push(b)
      for(const tile of risk)if(tile!==to.y*r.width+to.x)blocked.push({x:tile%r.width,y:Math.floor(tile/r.width)})
      const alt=router.avoid(h,to,blocked,'horizontal')
      if(alt&&!occupant(r,alt))return {...a,dx:alt.x-h.x,dy:alt.y-h.y}
    }
    // Predictions are advisory. With no detour, use the ordinary local
    // search, which checks live occupancy again. No intent survives a tick.
    if(!risk.size)return a
    const step=nextStep(r,h,to,p=>risk.has(p.y*r.width+p.x)||!!occupant(r,p))
    return step?{...a,dx:step.x-h.x,dy:step.y-h.y}:a
  }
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
