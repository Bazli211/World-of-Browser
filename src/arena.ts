// Crown trials play on a separate grid. A fighter's original position and health stay in the world.
import {consider,footwork,trialWarning} from './runebot.ts' // @basin
import {duelRunes,arenaOrigin,expire} from './weave.ts' // @basin
import { affinityOf, equipped } from './extensions.ts'
import { available, bonus, incoming, reach, cast, offensive, tactic } from './skills.ts'
import { dist, ensure } from './regions.ts'
import type { XY } from './regions.ts'
import type { Action, Hero, World } from './engine.ts'

export const ring={width:15,height:9,duration:240}
type Fighter=XY & {id:number,hp:number,cap:number,move:number,cast:number,pulse:number}
type Shot={side:number,path:XY[]}
export type Duel={faction:number,age:number,fighters:Fighter[],shots:Shot[]}
export const duelFor=(w:World,h:Hero)=>w.duels.find(d=>d.fighters.some(f=>f.id===h.id))
function cap(h:Hero){return 90+Math.min(4,h.guard)*7+(h.path==='ward'?14:0)}
export function challenge(a:Hero,b:Hero):Duel{
  const fighters=[a,b].map((h,i)=>({id:h.id,x:i?12:2,y:4,hp:cap(h),cap:cap(h),move:0,cast:0,pulse:0}))
  return {faction:a.faction,age:0,fighters,shots:[]}
}
const inside=(p:XY)=>Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.x<ring.width&&p.y>=0&&p.y<ring.height
export function validateDuels(w:World){
  const seen=new Set()
  ensure(Array.isArray(w.duels)&&w.duels.length<=w.crowns.length)
  for(const d of w.duels){
    ensure(Number.isSafeInteger(d.age)&&d.age>=0&&d.age<ring.duration&&!seen.has(d.faction))
    seen.add(d.faction)
    ensure(Array.isArray(d.fighters)&&d.fighters.length===2&&d.fighters[1].id===w.crowns[d.faction])
    ensure(d.fighters[0].id!==d.fighters[1].id&&dist(d.fighters[0],d.fighters[1])>0)
    for(const f of d.fighters){
      const h=w.heroes[f.id-1]
      ensure(h&&h.id===f.id&&h.faction===d.faction&&h.level>=3&&h.mode!=='dormant'&&inside(f))
      ensure([f.move,f.cast,f.pulse,f.hp,f.cap].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=ring.duration+40))
      ensure(f.hp>0&&f.hp<=f.cap&&f.cap===cap(h))
    }
    ensure(Array.isArray(d.shots)&&d.shots.length<=6&&d.shots.every(s=>[0,1].includes(s.side)&&Array.isArray(s.path)&&s.path.length>=1&&s.path.length<=10&&s.path.every(inside)))
  }
}
function bot(w:World,d:Duel,a:Fighter,b:Fighter,h:Hero):Action{
  const goal=dist(a,b)>(h.race?1:4)?b:undefined
  // Occasionally strafe to evade a travelling shot, at the cost of delaying an approach.
  const phase=(w.tick*(a.id%3+1)+a.id*7)%37
  if(!h.race&&dist(a,b)<4&&a.x!==b.x&&phase>=5)return {dx:Math.sign(a.x-b.x),attack:true,slot:tactic(w,h,dist(a,b)),burst:dist(a,b)<=3}
  if(phase<5)return {dy:a.y>=6||a.y>2&&w.tick%7<3?-1:1,attack:true}
  return {goal,attack:true,slot:tactic(w,h,dist(a,b)),burst:dist(a,b)<=3}
}
function hit(w:World,d:Duel,side:number,pulse=false,extra=0){
  const a=d.fighters[side],b=d.fighters[1-side],h=w.heroes[a.id-1]
  if(w.progression){h.mastery++;b.hp-=incoming(w,w.heroes[b.id-1],10+Math.min(4,h.power)*2+h.reinforcement+(h.path==='fury'?4:0)+arenaOrigin(h,dist(a,b)));return} // @basin
  const racial=h.race?dist(a,b)<=2:dist(a,b)>=3
  let amount=extra+bonus(w,h,'edge')*2+(pulse?16:10)+Math.min(4,h.power)*2+h.reinforcement+(racial?(h.race?2:7):0)+(h.path==='fury'?4:0)
  const element=affinityOf(w,h).reaction,technique=equipped(w,h)
  if(technique?.kind===(pulse?'burst':'strike'))amount+=technique.power
  const heal=(element==='drain'?3:0)+(technique?.kind==='mend'&&pulse?technique.power:0)
  if(heal&&a.hp>0)a.hp=Math.min(a.cap,a.hp+heal)
  if(element==='burn')amount+=2
  if(element==='push')amount+=2
  const damage=incoming(w,w.heroes[b.id-1],amount)
  if(!damage)return
  b.hp-=damage
  if(element==='root')b.move=Math.max(b.move,d.age+4)
  if(element==='chill')b.cast=Math.max(b.cast,d.age+3)
  if(element==='push'){
    const p={x:b.x+Math.sign(b.x-a.x),y:b.y+Math.sign(b.y-a.y)}
    if(inside(p))Object.assign(b,p)
  }
}
// Resolve both inputs before checking the result, including simultaneous hits.
export function fight(w:World,d:Duel,inputs:Map<number,Action>){
  d.age++
  if(w.progression){d.residue??=[];expire(d)} // @basin
  // Choose uncontrolled trial steps together. Resolve in normal fighter order. // @basin
  const moves=w.progression&&d.fighters.map((a,i)=>{ // @basin
    const h=w.heroes[a.id-1],b=d.fighters[1-i] // @basin
    if(inputs.has(a.id)||h.soul.pending||a.move>d.age)return null // @basin
    return footwork(w.tick,d,h,a,b,bot(w,d,a,b,h),trialWarning(d,w.heroes[b.id-1])) // @basin
  }) // @basin
  for(const [i,a] of d.fighters.entries()){
    const h=w.heroes[a.id-1],b=d.fighters[1-i]
    const cmd=inputs.get(a.id)??bot(w,d,a,b,h)
    if(moves&&moves[i])Object.assign(cmd,moves[i],{goal:undefined}) // @basin
    if(w.progression&&h.soul.pending&&(!inputs.has(a.id)||!cmd.dx&&!cmd.dy))continue // @basin
    let {dx=0,dy=0}=cmd
    if(!dx&&!dy&&cmd.goal){
      dx=Math.sign(cmd.goal.x-a.x)
      if(!dx)dy=Math.sign(cmd.goal.y-a.y)
    }
    const p={x:a.x+dx,y:a.y+dy}
    if(a.move<=d.age&&Math.abs(dx)+Math.abs(dy)===1&&inside(p)&&dist(p,b)){
      Object.assign(a,p);a.move=d.age+2
    }
  }
  // Establish both defenses before either side deals damage.
  const actions=d.fighters.map((a,i)=>inputs.get(a.id)??bot(w,d,a,d.fighters[1-i],w.heroes[a.id-1]))
  if(w.progression)d.fighters.forEach((p,i)=>{if(!inputs.has(p.id))actions[i]=consider(w,d,w.heroes[p.id-1],p,actions[i])}) // @basin
  if(w.progression)duelRunes(w,d,actions,incoming) // @basin
  else{ // @basin
  const strikes=actions.map((action,i)=>{
    const a=d.fighters[i],h=w.heroes[a.id-1],n=available(w,h,action.slot!)
    if(!n||offensive(n)&&dist(a,d.fighters[1-i])>reach(n))return 0
    const rank=cast(w,h,n)
    return offensive(n)?rank*2+(n.effect==='storm'?4:0):0
  })
  for(const [side,a] of d.fighters.entries()){
    const b=d.fighters[1-side],n=dist(a,b)
    const cmd=actions[side]
    if(strikes[side])hit(w,d,side,false,strikes[side])
    if(cmd.attack&&a.cast<=d.age&&n<=10){
      const path=[]
      for(let i=1;i<=n;i++)path.push({x:Math.round(a.x+(b.x-a.x)*i/n),y:Math.round(a.y+(b.y-a.y)*i/n)})
      d.shots.push({side,path})
      a.cast=d.age+8
    }
    if(cmd.burst&&a.pulse<=d.age&&n<=3){a.pulse=d.age+35;hit(w,d,side,true)}
  }
  } // @basin
  d.shots=d.shots.filter(s=>{
    const p=s.path.shift()!
    if(dist(p,d.fighters[1-s.side])===0){hit(w,d,s.side);return false}
    return s.path.length>0
  })
  const [a,b]=d.fighters
  if(d.age<ring.duration&&a.hp>0&&b.hp>0)return 0
  return Math.max(0,a.hp)*b.cap>Math.max(0,b.hp)*a.cap?a.id:b.id
}
