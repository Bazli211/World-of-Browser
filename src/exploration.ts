// Select a destination across the world, then walk one connected gate at a time.
import { creature } from './extensions.ts'
import { gates } from './regions.ts'
import type { World, Hero, Region } from './engine.ts'

export type Exploration={recent:string[],target:string,stays:{id:string,at:number}[]}
export function routes(w:World,from:string){
  const paths=new Map([[from,{first:'',distance:0}]])
  for(const [id,path] of paths){
    for(const exit of gates(w.regions,id)){
      if(!paths.has(exit.to))paths.set(exit.to,{first:path.first||exit.to,distance:path.distance+1})
    }
  }
  return paths
}
function preference(w:World,h:Hero,r:Region,distance:number){
  const home=r.controller===h.faction
  const work=h.contract?.place===r.id?3:0
  if(h.persona==='Hunter'){
    const prey=r.beasts.reduce((sum,b)=>sum+(b.spawn?0:creature(w,r,b).xp),0)
    return work+Math.min(4,prey/70)-distance/4
  }
  if(h.persona==='Warden')return work+(home?0:3)-r.influence[h.faction]/5-distance/4
  return work/2+Math.min(distance,3)/2
}
export function plan(w:World,h:Hero){
  const memory=h.exploration
  const paths=routes(w,h.regionId)
  let high=-Infinity
  for(const r of w.regions){
    const route=paths.get(r.id)
    if(!route?.distance)continue
    const index=memory.recent.indexOf(r.id)
    // A pass through a gate is a discovery, but only a stay refreshes the return timer.
    // Bounded preferences break ties. A long absence eventually outweighs them.
    const last=memory.stays.find(s=>s.id===r.id)
    // A known hunting partner makes a return visit more attractive. A Warden
    // favours contested territory. Neither bonus can displace a discovery.
    const partner=h.life.ties.some(t=>t.hunts>t.losses+t.wins&&w.heroes[t.id-1].regionId===r.id&&w.heroes[t.id-1].mode!=='dormant')
    const rating=preference(w,h,r,route.distance)+(partner?1:0)+(h.life.goal==='Defend territory'&&r.controller!==h.faction?2:0)
    const score=index<0?1e12+rating:!last?1e11+rating:(w.tick-last.at)/600+rating-route.distance/2
    if(score>high){high=score;memory.target=r.id}
  }
  h.journey=paths.get(memory.target)?.first??''
}
export function arrive(w:World,h:Hero){
  const memory=h.exploration
  memory.recent=memory.recent.filter(id=>id!==h.regionId)
  memory.recent.push(h.regionId)
  if(h.regionId===memory.target||h.mode!=='auto')memory.target=''
  if(!memory.target){
    memory.stays=memory.stays.filter(s=>s.id!==h.regionId)
    memory.stays.push({id:h.regionId,at:w.tick})
  }
  h.journey=memory.target?routes(w,h.regionId).get(memory.target)?.first??'':''
}
