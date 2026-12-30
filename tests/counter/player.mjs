// Independent client decisions. No call to bot, consider or stance.
// Project the visible ring using the same clip and paid warning as a seated player.
import {dist} from '../../src/regions.ts'
import {aimFor,warning,same,shape} from '../../src/aim.ts'
import {choice,rune} from '../../src/runes.ts'
export function visible({w,d},h){
 const [p,b]=d.fighters[0].id===h.id?d.fighters:[d.fighters[1],d.fighters[0]]
 const display=({x,y,id,cap,hp})=>({x,y,id,cap,hp})
 const other=w.heroes[b.id-1],c=other.soul.pending
 return {tick:w.tick,h:{id:h.id,mode:'active',level:h.level,race:h.race,hp:p.hp,soul:h.soul,build:h.build},
   z:{age:d.age,fighters:[display(p),display(b)],residue:d.residue.map(({x,y,id,kind,end,pulse,owner})=>({x,y,id,kind,end,pulse,owner}))},
   danger:c?warning(d,other,c.origin,rune(other,c.id),c).map(q=>({...q,due:c.due})):[],
   dots:d.shots.map(s=>({x:s.path[0].x,y:s.path[0].y}))}
}
export function decide({h,z,danger,tick,dots},type){
 const [p,b]=z.fighters,r=dist(p,b),react=type==='R',c=h.soul.pending
 if(c){
  if(react&&!c.guided&&c.aim.pivot){
   const bend=a=>shape(z,c.origin,rune(h,c.id),a).some(q=>same(q,b))
   if(!bend(c.aim)&&bend({...c.aim,turn:-c.aim.turn}))return {guide:c.seq}
  }
  return {}
 }
 const step={attack:true}
 const phase=(tick+7*h.id)%37
 const forward=Math.sign(b.x-p.x)
 if(react&&danger.some(q=>same(p,q))){
   const moves=[[0,p.y>=5?-1:1],[0,p.y>=5?1:-1],[forward||1,0],[-forward||-1,0]]
   for(const [dx,dy] of moves){
     const q={x:p.x+dx,y:p.y+dy}
     if(q.x<0||q.y<0||q.x>=15||q.y>=9||same(q,b)||danger.some(v=>same(v,q))||dots.some(v=>same(v,q))||z.residue.some(m=>m.pulse===z.age+1&&same(m,q)))continue
     return {dx,dy,attack:true}
   }
 }
 // Both sides approach the three-tile launch line. Periodic sidestep on approach.
 if(r>3){
   if(phase<5)step.dy=p.y>4?-1:1
   else if(Math.abs(b.x-p.x)>=Math.abs(b.y-p.y))step.dx=forward
   else step.dy=Math.sign(b.y-p.y)
 }else if(p.y!==b.y&&forward)step.dy=Math.sign(b.y-p.y)
 else if(react&&r!==(h.race?2:3)&&forward)step.dx=(h.race?1:-1)*forward
 if(r<=5&&h.soul.channel>=20&&h.soul.shared<=tick){
  for(const k of [0,1,2,-1]){
   const a=k<0?{burst:true}:{slot:k,expected:h.build.slots[k]}
   const n=choice(h,a,tick)
   if(!n)continue
   const q=aimFor(z,h,p,n)
   if(q?.cells.some(v=>same(v,b)))return {...a,aim:q.aim}
  }
 }
 return step
}
export function order(state,types,delay,queue){
 const issue=new Map(),idle=new Map()
 state.pair.forEach((h,i)=>{
   if(types[i]==='N')return
   idle.set(h.id,{})
   issue.set(h.id,decide(visible(state,h),types[i]))
 })
 queue.push(issue)
 return queue.length>=delay?queue.shift():idle
}
