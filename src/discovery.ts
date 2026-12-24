// A traveller sees a short stretch of public road and nearby sites. No
// distant actor or undiscovered destination enters its scoring function.
import {dist,ground,inside,live,open,tile} from './regions.ts'
import type {Hero,Region} from './engine.ts'
import type {XY} from './regions.ts'
export type Site=XY & {id:string,name:string,kind:string}
export type Survey={heading:number,segments:number,site:string,label:string,why:string}
export type Notes={known:string[],visited:string[]}
const dirs=[[1,0],[-1,0],[0,1],[0,-1]]
const road=(r:Region,p:XY)=>inside(r,p)&&':='.includes(tile(r,p))
const advance=(p:XY,d:number)=>({x:p.x+dirs[d][0],y:p.y+dirs[d][1]})
// Markers can be noticed from a short approach around one bend, including
// the path off a road into a clearing. No sensing through a sealed wall.
function approach(r:Region,h:Hero,s:Site,horizontal:boolean){
  let x=h.x,y=h.y
  while(s.x!==x||s.y!==y){
    if(horizontal?x!==s.x:y===s.y)x+=Math.sign(s.x-x)
    else y+=Math.sign(s.y-y)
    if(!open(r,{x,y}))return false
  }
  return true
}
function keep(list:string[],id:string){
  const i=list.indexOf(id)
  if(i>=0)list.splice(i,1)
  list.unshift(id)
  if(list.length>24)list.pop()
}
export function visit(h:Hero,id:string){
  if(h.notes&&id)keep(h.notes.visited,id)
}
export function choose(r:Region,h:Hero,survey:Survey){
  const index=ground(r)!
  const kinds=h.persona==='Warden'?['bridge','settlement']:h.persona==='Hunter'?['habitat']:['pass','landmark','gate']
  const notes=h.notes??={known:[],visited:[]}
  let best=-Infinity,pick:Site|undefined,why=''
  const nearby=live(r,h,20)
  for(const s of index.sites??[]){
    const distance=Math.abs(s.x-h.x)+Math.abs(s.y-h.y)
    if(distance>20||!distance||!index.same(s,h))continue
    if(!approach(r,h,s,true)&&!approach(r,h,s,false))continue
    keep(notes.known,s.id)
    const rank=kinds.indexOf(s.kind)
    if(rank<0||s.kind==='gate'&&dist(s,h.trip?.origin??h)===0)continue
    const risk=nearby.filter(b=>dist(b,s)<5).length
    const remembered=notes.visited.indexOf(s.id)
    const score=60-10*rank-distance-12*risk-(remembered<0?0:Math.max(0,60-5*remembered))
    if(score>0&&score>best){
      best=score;pick=s
      why=h.persona+' saw '+s.kind+' within '+distance+' steps, '+risk+' nearby threats, '+
        (remembered<0?'unvisited':'remembered')
    }
  }
  if(pick){
    survey.site=pick.id;survey.label=pick.name;survey.why=why
    return {x:pick.x,y:pick.y}
  }
  // Stop at junctions. Prefer a long unexplored stretch over turning back.
  // The distance limit is per observation and the segment limit is per trip.
  if(++survey.segments>96)return
  let next:XY|undefined,heading=-1,score=0
  for(let d=0;d<4;d++){
    if(survey.heading>=0&&d===(survey.heading^1))continue
    let q:XY=h
    for(let n=1;n<=24;n++){
      q=advance(q,d)
      if(!road(r,q))break
      // Explorers favor an outward branch over continuing straight at a fork.
      const home=h.trip?.origin??h
      const outward=(q.x-h.x)*(h.x-home.x)+(q.y-h.y)*(h.y-home.y)>0
      const turn=h.persona==='Explorer'&&d!==survey.heading&&outward
      const quality=n+(turn?3:d===survey.heading?1:0)
      if(quality>score){score=quality;next=q;heading=d}
      const side=d<2?2:0
      if(road(r,advance(q,side))||road(r,advance(q,side+1)))break
    }
  }
  survey.heading=heading
  return next
}
