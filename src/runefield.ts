import {consider} from './runebot.ts'
import {dist,live,quarry} from './regions.ts'
import {weave,expire,forget} from './weave.ts'

// Only the autonomous planner can yield this particular skipped search.
// An empty player packet or an expedition hold is a different action.
export const quiet=Object.freeze({})

export function fieldStep(w,r,actors,lead,guests,inputs,fx,duel,brain,steer,execute,damage,line){
  expire(r)
  const turns=[]
  let guards
  const free=h=>h.mode==='auto'&&!guests.has(h.id)&&h.regionId===r.id&&h.hp>0&&
    !h.soul.pending&&!duel(w,h)&&h.cooldown<=w.tick
  for(const h of actors){
    if(duel(w,h))continue
    const auto=h.mode==='auto'&&!guests.has(h.id)
    let a=guests.get(h.id)??(auto?brain(w,r,h):inputs)
    if(duel(w,h))continue
    if(h.soul.pending&&(auto||!a.dx&&!a.dy))a={guide:a.guide}
    else if(!auto)a=steer(w,r,h,a)
    execute(w,r,h,a,fx)
    if(h.regionId!==r.id){forget(w,h);continue}
    const order=auto?consider(w,r,h,h,a):a
    if(auto&&a===quiet&&order.slot===undefined&&!order.burst&&free(h)){
      const b=live(r,h,1).sort((x,y)=>dist(h,x)-dist(h,y)).find(x=>line(r,h,x).length)
      if(b){
        guards??=new Map()
        guards.set(h,b)
        order.attack=true
      }
    }
    turns.push([h,h,order])
  }
  weave(w,r,turns.filter(([h])=>!duel(w,h)),(h,b,n,a)=>{
    if(b){damage(w,r,b,h,n,fx);return}
    if(h.cooldown>w.tick)return
    // A pulse or an earlier release may have removed the chosen threat.
    const guard=guards?.get(h)
    if(guard&&(!free(h)||quarry(r,guard.id)!==guard||dist(h,guard)>1))return
    const target=guard??quarry(r,a.prey)??live(r,h,6).sort((x,y)=>dist(h,x)-dist(h,y)).find(x=>line(r,h,x).length)
    if(!target||dist(h,target)>6)return
    const path=line(r,h,target)
    if(!path.length)return
    r.bolts.push({path,owner:h.id,target:target.id,origin:{x:h.x,y:h.y}})
    h.cooldown=w.tick+6;h.face=Math.sign(target.x-h.x)||h.face
    fx.push({x:h.x,y:h.y,label:'',kind:'cast',tint:'#eee5ca'})
  },fx)
}
