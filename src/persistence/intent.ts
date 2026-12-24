// Exact continuation runs after the saved closures have been installed.
// Validate decisions against their original static topology without making
// a fresh decision on the actor's behalf.
import { bounded, camp, dist, ensure, gates, ground, inside, only } from '../regions.ts'
import type { World, Hero, Region } from '../engine.ts'

// Map packs add exactly one edge to an earlier parent. The first hop is
// unique even if a closure currently prevents a traveller using it.
function itinerary(w:World,h:Hero){
  const {target,stays}=h.exploration
  only(h.exploration,'recent target stays')
  ensure(stays.length>0,'Missing travel history')
  let previous=0
  for(const s of stays){
    only(s,'id at')
    ensure(bounded(s.at,previous,w.tick))
    previous=s.at
  }
  if(!target){ensure(target===''&&h.journey==='');return}
  const paths=new Map([[h.regionId,{first:'',canClose:false}]])
  for(const [id,path] of paths)for(const g of gates(w.regions,id)){
    if(paths.has(g.to))continue
    // Leaving a generated region or arriving away from its fixed entry can
    // depend on crossings. These may already have reopened since arrive().
    const here=ground(w.regions.find(r=>r.id===id)!)
    const next=ground(w.regions.find(r=>r.id===g.to)!)
    const entry=next?.sites?.find(s=>s.kind==='gate')
    const canClose=path.canClose||!!here||!!entry&&dist(entry,g.arrival)>0
    paths.set(g.to,{first:path.first||g.to,canClose})
  }
  const path=paths.get(target)
  ensure(target!==h.regionId&&path,'Unknown final destination.')
  ensure(h.journey===path.first||h.journey===''&&path.canClose,'Inconsistent next gate.')
}

function expedition(w:World,h:Hero,r:Region){
  const t=h.trip!,index=ground(r)
  ensure(h.mode==='auto'&&index?.router&&index.staticSame&&index.key&&t.region===r.id,'Expedition in the wrong region.')
  const survey=Object.hasOwn(t,'survey'),hunt=Object.hasOwn(t,'hunt')
  only(t,'region origin target phase started revision waiting retry attempts purpose reason previous progress moves arrived'+(survey?' survey':'')+(hunt?' hunt':''))
  for(const q of [t.origin,t.target,t.previous]){
    only(q,'x y')
    ensure(inside(r,q)&&index.staticSame(q),'Unreachable expedition point.')
  }
  // A closure may have occurred after this traveller's last turn. Its
  // observed revision is a valid older set, not necessarily today's set.
  ensure(typeof t.revision==='string'&&t.revision.length<=640&&t.revision.startsWith(index.key))
  const suffix=t.revision.slice(index.key.length),seen=JSON.parse(suffix)
  ensure(Array.isArray(seen)&&seen.length<=6&&suffix===JSON.stringify(seen))
  ensure(seen.every((id,i)=>(!i||seen[i-1]<id)&&index.crossings?.some(s=>s.id===id)))
  ensure(bounded(t.started,0,w.tick)&&bounded(t.progress,t.started,w.tick)&&bounded(t.moves,0,t.progress-t.started))
  ensure(t.moves>0||t.progress===t.started)
  ensure(!t.arrived?t.arrived===0:bounded(t.arrived,Math.max(1,t.started),w.tick))
  ensure(['','retreat','crown duty','road exhausted','unreachable','obstructed'].includes(t.reason))
  ensure(t.phase===(t.arrived||t.reason?'back':'out'))
  if(t.arrived)ensure(!t.reason||t.reason==='retreat')
  if(t.reason==='retreat')ensure(!dist(t.origin,camp(r,h.homeCamp)))
  if(t.reason==='road exhausted')ensure(survey&&!t.survey!.site)
  ensure(['','occupied','disconnected'].includes(t.waiting))
  ensure(bounded(t.attempts,0,11)&&!!t.waiting===!!t.attempts)
  // A successful step can leave its previous retry deadline in the past.
  ensure(bounded(t.retry,t.waiting?1:0,r.clock+(t.waiting==='occupied'?3:60)))
  if(hunt){
    const u=t.hunt!
    only(u,'slot until resume')
    ensure(h.persona==='Hunter'&&bounded(u.slot,0,r.beasts.length-1))
    // A vanished prey shortens pursuit, but leaves its resume time intact.
    ensure(bounded(u.until,1,r.clock+16)&&bounded(u.resume,65,r.clock+64)&&bounded(u.resume-u.until,48,64))
  }
  if(!survey){ensure(t.purpose==='assigned');return}
  const s=t.survey!,warden=h.persona==='Warden',hunter=h.persona==='Hunter'
  only(s,'heading segments site label why')
  ensure(t.purpose===(warden?'patrol':hunter?'scout a habitat':'explore')&&h.notes)
  // The terminal unsuccessful observation increments the segment count to 97.
  ensure(bounded(s.heading,-1,3)&&bounded(s.segments,0,97))
  if(!s.site){
    ensure(s.site===''&&s.label===''&&s.why===''&&s.segments>0&&!t.arrived)
    if(s.segments===97)ensure(t.phase==='back')
    return
  }
  const site=index.sites?.find(a=>a.id===s.site)
  ensure(site&&s.label===site.name&&!dist(site,t.target)&&s.segments<=96)
  ensure((warden?['bridge','settlement']:hunter?['habitat']:['pass','landmark','gate']).includes(site.kind))
  ensure(h.notes.known.includes(s.site)&&(!t.arrived||h.notes.visited.includes(s.site)))
  const prefix=h.persona+' saw '+site.kind+' within '
  ensure(typeof s.why==='string'&&s.why.startsWith(prefix)&&s.why.length<=120)
  const parts=/^([1-9]|1[0-9]|20) steps, (0|[1-9][0-9]?) nearby threats, (unvisited|remembered)$/.exec(s.why.slice(prefix.length))
  ensure(parts&&+parts[2]<=r.beasts.length)
}

export function validateIntent(w:World):void{
  const ids=new Set(w.regions.flatMap(r=>ground(r)?.sites?.map(s=>s.id)??[]))
  for(const h of w.heroes){
    itinerary(w,h)
    if(Object.hasOwn(h,'notes')){
      only(h.notes!,'known visited')
      // Independent 24-entry evictions allow a visited site to leave known.
      for(const list of [h.notes!.known,h.notes!.visited])
        ensure(Array.isArray(list)&&list.length<=24&&new Set(list).size===list.length&&list.every(id=>ids.has(id)),'Invalid discovery list.')
    }
    if(Object.hasOwn(h,'trip'))expedition(w,h,w.regions.find(a=>a.id===h.regionId)!)
  }
}
