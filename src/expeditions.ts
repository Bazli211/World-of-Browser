// Only an experimental region can supply the navigation hook. Keep actor
// decisions on the transaction draft, separate from disposable graph caches.
import {choose,visit} from './discovery.ts'
import type {Survey} from './discovery.ts'
import {camp,dist,ensure,ground,live,gates} from './regions.ts'
import {tactic} from './skills.ts'
import {maxHP,announce,remember,day} from './engine.ts'
import type {Hero,World,Region,Action} from './engine.ts'
import type {XY} from './regions.ts'
import type {routes} from './routes.ts'

export type Router=ReturnType<typeof routes>
export type Trip={
  hunt?:{slot:number,until:number,resume:number},survey?:Survey,region:string,origin:XY,target:XY,phase:'out'|'back',started:number,
  revision:string,waiting:string,retry:number,attempts:number,
  purpose:string,reason:string,previous:XY,progress:number,moves:number,arrived:number
}
const coords=(q:XY)=>'('+q.x+', '+q.y+')'
function log(w:World,h:Hero,message:string){
  const line=h.name+' '+message
  announce(w,line)
  remember(h,'Day '+day(w)+' · '+line)
}
function abandon(w:World,h:Hero,t:Trip,reason:string){
  if(!t.reason)log(w,h,'abandoned the expedition ('+reason+').')
  t.reason=reason;t.phase='back';t.retry=0;t.waiting='';t.attempts=0
}
const revision=(r:Region)=>ground(r)!.key+JSON.stringify(r.roadblocks??[])
const point=({x,y}:XY)=>({x,y})
export function assign(w:World,h:Hero,to:XY,purpose='assigned'){
  const r=w.regions.find(r=>r.id===h.regionId)
  const index=r&&ground(r)
  ensure(w.heroes.includes(h)&&h.mode==='auto'&&!h.trip&&index?.router&&index.same(to,h),'Invalid expedition')
  const aim=purpose==='assigned'?'reach '+coords(to):purpose
  log(w,h,'set out from '+coords(h)+' to '+aim+'.')
  h.trip={region:h.regionId,origin:point(h),target:point(to),phase:'out',started:w.tick,
    revision:revision(r!),waiting:'',retry:0,attempts:0,purpose,reason:'',previous:point(h),progress:w.tick,moves:0,arrived:0}
}
export function cancelTrip(w:World,h:Hero,reason:string){
  if(!h.trip)return
  if(reason==='returned'){
    log(w,h,(h.trip.reason==='retreat'?'reached camp at ':'returned to ')+coords(h)+'.')
  }else abandon(w,h,h.trip,reason)
  delete h.trip
  h.nextTrip=w.tick
}
export function navigate(w:World,r:Region,h:Hero):Action|undefined{
  // Reserve at most eight navigation decisions across all regions. Rotate
  // the admitted IDs every three ticks, including off-screen regional turns.
  const count=w.heroes.length
  if(count>8&&(h.id-1+Math.floor(w.tick/3))%count>=8)return {attack:true}
  const index=ground(r)!
  if(!h.trip&&!h.journey&&w.tick<h.nextTrip&&index.objective&&index.same(index.objective,h))
    assign(w,h,index.objective)
  if(!h.trip&&!h.journey&&!index.objective&&h.visits&&w.tick<h.nextTrip&&index.sites?.length&&
      gates(w.regions,r.id).some(g=>!dist(g,h))){
    const survey={heading:-1,segments:0,site:'',label:'',why:''}
    const goal=choose(r,h,survey)
    if(goal){
      assign(w,h,goal,h.persona==='Warden'?'patrol':h.persona==='Hunter'?'scout a habitat':'explore')
      h.trip!.survey=survey
    }
  }
  const t=h.trip
  if(!t)return
  if(t.region!==r.id){cancelTrip(w,h,'left region');return}
  const router=index.router!
  const version=revision(r)
  if(version!==t.revision){
    t.revision=version;t.retry=0;t.waiting='';t.attempts=0
  }
  if(dist(h,t.previous)){
    t.attempts=0;t.waiting='';t.previous=point(h);t.progress=w.tick;t.moves++
  }
  // Review the active purpose before picking another region. A scheduled
  // review alone can never preempt a crossing that is making progress.
  const retreat=h.hp<maxHP(h)*(h.persona==='Warden'?.50:h.persona==='Hunter'?.23:.32)
  const duty=w.civ.crises.some(c=>c.id===h.id||c.king===h.id)
  if(retreat&&t.reason!=='retreat'){
    abandon(w,h,t,'retreat')
    t.origin=point(camp(r,h.homeCamp))
  }else if(t.phase==='out'){
    if(duty)abandon(w,h,t,'crown duty')
    else if(!dist(h,t.target)){
      if(t.survey&&!t.survey.site){
        const ahead=choose(r,h,t.survey)
        if(ahead)t.target=ahead
        else abandon(w,h,t,'road exhausted')
      }else{
        t.arrived=w.tick
        if(t.survey){
          const first=!h.notes?.visited.includes(t.survey.site)
          log(w,h,(first?'discovered ':'revisited ')+t.survey.label+' at '+coords(h)+'.')
          visit(h,t.survey.site)
        }else log(w,h,'reached the objective at '+coords(h)+'.')
      }
    }
    if(t.arrived||t.reason){
      t.phase='back';t.retry=0;t.attempts=0
    }
  }
  if(t.phase==='back'&&!dist(h,t.origin)){
    cancelTrip(w,h,'returned')
    return {}
  }
  // Hunters can briefly leave a route for prey. Use regional ticks and a
  // cooldown so moving prey cannot monopolize a journey. The normal action
  // resolver owns pursuit, range, technique costs, impact and kill credit.
  if(h.persona==='Hunter'&&t.phase==='out'&&!t.waiting){
    if(!t.hunt||r.clock>=t.hunt.resume){
      const prey=live(r,h,8).filter(b=>index.same(b,h)).sort((a,b)=>dist(a,h)-dist(b,h)||a.id-b.id)[0]
      if(prey)t.hunt={slot:prey.id,until:r.clock+16,resume:r.clock+64}
    }
    const hunt=t.hunt
    if(hunt&&r.clock<hunt.until){
      const b=r.beasts[hunt.slot]
      if(b&&!b.spawn&&dist(h,b)<=10&&index.same(b,h))
        return {prey:b.id,attack:true,slot:tactic(w,h,dist(h,b))}
      hunt.until=r.clock
    }
  }
  if(h.move>w.tick||r.clock<t.retry)return {attack:true}
  const dest=t.phase==='out'?t.target:t.origin
  if(!index.same(dest,h)){
    if(t.waiting!=='disconnected'){
      t.waiting='disconnected';t.retry=r.clock+60;t.attempts++
    }else if(t.phase==='out'){
      abandon(w,h,t,'unreachable')
    }else cancelTrip(w,h,'return blocked')
    return {attack:true}
  }
  const occupied=new Set(live(r).map(b=>b.y*r.width+b.x))
  const step=router.step(h,dest,
    occupied.size?q=>occupied.has(q.y*r.width+q.x):undefined)
  if(step)return {dx:step.x-h.x,dy:step.y-h.y,attack:true}
  t.waiting='occupied';t.retry=r.clock+3
  if(++t.attempts>=12){
    if(t.phase==='out'){
      abandon(w,h,t,'obstructed')
    }else cancelTrip(w,h,'return blocked')
  }
  return {attack:true}
}
