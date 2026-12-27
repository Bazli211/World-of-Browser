// One transient selection per Standard seat. Generation and epoch are bound
// by Room.exchange. The high-water mark outlives a cancellation or stop.
import {region} from '../../src/engine.ts'
import {dist} from '../../src/regions.ts'
import {trailIssue} from '../../src/trails.ts'
import {visible} from './pages.mjs'
import {requireThat} from './schema.mjs'

export function resetWalk(s){
  s.walkNo=0
  s.walk=s.nav=null
}

export function motion(s,{walk:id,a},now,permitted){
  if(id!==undefined){
    if(id<s.walkNo||id===s.walkNo&&(!s.walk||now>=s.held.until))return
    if(id===s.walkNo){
      requireThat(!dist(a.goal,s.walk.goal))
      if(!permitted)return // The committed observer retires out-of-view goals.
    }else{
      requireThat(permitted,400,'Target outside current view')
      s.walkNo=id
      s.walk={id,goal:{...a.goal},recent:[],idle:0}
      s.nav=null
    }
  }else{
    requireThat(permitted,400,'Target outside current view')
    s.walk=null
    if(a.dx||a.dy||a.attack||a.prey!==undefined||a.travel)s.nav=null
  }
  s.held={a:structuredClone(a),until:now+600}
}

// Called on the completed draft. All fallible reads precede publication.
// Keep terminal messages until superseded, even after packet loss.
export function observeWalk(w,s,now){
  const {id,goal,recent,idle}=s.walk
  const h=w.heroes[s.id-1],r=region(w,h),walk={id,goal,recent:recent.slice(),idle}
  const reason=!dist(h,goal)?null:now>=s.held.until?'expired':
    !visible(r,h,goal)?'outside':trailIssue(walk,r,h,goal)
  if(reason===undefined)return {walk}
  const nav={id,ctx:s.ctx,status:reason?'stopped':'arrived',reason,tick:w.tick}
  return {walk:null,held:null,nav}
}
