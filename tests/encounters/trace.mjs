// Diagnose the first browser stop in a scored trip. The detour, if requested,
// is a separate human input trace and is never used to amend the score.
import {prepareFrontier,signpost} from '../../src/frontier.ts'
import {player,tick} from '../../src/engine.ts'
import {ground,dist,open,occupant,nextStep,gates} from '../../src/regions.ts'
import {trailWatch} from '../../src/trails.ts'
const [, ,id='118',width='256',site='hollow',policy='encounters',waypoint]=process.argv
const draft=prepareFrontier(+id,+width,'Rowan',0,0,false,policy)
while(!draft.stage.slice()){}
const w=draft.finish(),r=w.regions[1],h=player(w),watch=trailWatch()
const find=s=>ground(r).sites.find(t=>t.id==='wob.frontier:'+s)
const gate=gates(w.regions,r.id).find(g=>g.to===w.regions[0].id)
let stop,arrival,returned,via
const xy=({x,y})=>[x,y]
const obs=()=>{
  const target=arrival?gate:find(site)
  const live=r.beasts.filter(b=>!b.spawn)
  const bystander=nextStep(r,h,target)&&live.filter(b=>nextStep(r,h,target,v=>!!occupant(r,v,b)))
  return {tick:w.tick,position:xy(h),target:xy(target),move:h.move,unoccupied:nextStep(r,h,target)??null,
    current:nextStep(r,h,target,v=>!!occupant(r,v))??null,occupants:live.map(b=>[b.id,...xy(b),dist(b,h)]),
    suggested:ground(r).router.step(h,target,v=>!!occupant(r,v)),singleBlock:bystander?.map(b=>b.id),signs:ground(r).sites.map(s=>[s.name,...xy(s)])}
}
let snapshot
while(w.tick<12000){
  let cmd=h.regionId!==r.id?{travel:r.id}:via?{goal:via,attack:true}:arrival?{travel:gate.to,attack:true}:{goal:find(site),attack:true}
  if(stop&&waypoint==='directions'){
    const q=ground(r).router.step(h,arrival?gate:find(site),v=>!!occupant(r,v))
    if(q)cmd={dx:q.x-h.x,dy:q.y-h.y,attack:true}
    if(arrival&&!dist(h,gate))cmd={travel:gate.to,attack:true}
  }
  tick(w,cmd)
  if(h.regionId!==r.id){if(arrival){returned=w.tick;break}continue}
  signpost(r,h)
  if(!arrival&&!dist(h,find(site)))arrival=w.tick
  if(via&&!dist(h,via))via=null
  const warning=watch.observe(w,cmd.goal,cmd.travel)
  if(warning&&!stop){
    snapshot=obs();stop=warning
    if(!waypoint)break
    if(waypoint!=='directions'){via=find(waypoint);if(!via||!open(r,via))throw Error('Invalid detour')}
  }
}
console.log(JSON.stringify({id,width,site,policy,waypoint,arrival,returned,stop,snapshot,last:returned?null:obs()}))
