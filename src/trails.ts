import { player, region } from './engine.ts'
import type { World,Region,Hero } from './engine.ts'
import type { XY } from './regions.ts'
import { dist, spec, ground, reachable, gates, open, occupant } from './regions.ts'

export function siteList(w:World,html:(s:string)=>string,btn:(act:string,label:string)=>string){
  const r=region(w),h=player(w),sites=ground(r)?.sites
  const reports=w.heroes.filter(a=>a.mode==='auto'&&a.owned).map(a=>{
    const t=a.trip
    return '<small>'+html(a.name)+' · '+html(spec(region(w,a)).name)+' · '+
      html(t?(t.phase==='back'?'Returning':t.survey?.label||t.purpose):a.journey?'Heading to a gate':'Roaming')+'</small>'
  }).join(' ')
  const expedition=h.notes?.visited.includes('wob.frontier:spire')
  const instruction=sites?(expedition?'Sun Spire reached. Travel to the Vale to finish your return.':'Choose a trail. Move manually to cancel.') :
    expedition&&r===w.regions[0]?'Sun Spire visited · You made it back to the Vale.':'Travel to Basin from the Vale. Open M there to follow a marked trail.'
  const intro='<div class="fieldnote">'+instruction+reports+'</div>'
  if(!sites)return intro
  const marked=sites.filter(s=>s.kind!=='gate')
  const count=marked.filter(s=>h.notes?.visited.includes(s.id)).length
  return intro+'<h3>Basin trails · '+count+' / '+marked.length+'</h3><p>Follow a bridge and pass east to Sun Spire. A check marks a visit to the sign itself. Paths can be quiet. Hold Space to attack nearby creatures.</p>'+sites.map((s,i)=>{
    if(s.kind==='gate')return ''
    const action=!dist(h,s)?'Here':open(r,s)&&reachable(r,s,h)?btn('trail-'+i,'Walk'):'Closed'
    return '<div class="row"><div><b>'+(h.notes?.visited.includes(s.id)?'✓ ':'')+html(s.name)+'</b><small>'+html(s.kind)+' · '+s.x+', '+s.y+'</small></div>'+action+'</div>'
  }).join('')
}

// Player intentions expire with their view. Track recent distinct tiles to
// distinguish a detour from an immobile or oscillating goal.
export function trailIssue(state:{idle:number,recent:number[]},r:Region,h:Hero,target:XY){
  if(!open(r,target)||!reachable(r,target,h))return 'closed'
  const tile=h.y*r.width+h.x
  if(!state.recent.includes(tile)){
    if(state.recent.length===16)state.recent.shift()
    state.recent.push(tile)
    state.idle=0
  }else if(++state.idle>=24)return occupant(r,target)?'occupied':'blocked'
}
export function trailWatch(){
  let intent=''
  const state={idle:0,recent:[] as number[]}
  function reset(){
    intent='';state.idle=state.recent.length=0
  }
  function observe(w:World,goal?:XY,route?:string){
    const r=region(w),h=player(w)
    const target=route?gates(w.regions,r.id).find(g=>g.to===route):goal
    if(!target||!ground(r)){reset();return}
    const key=[h.id,h.falls,r.id,target.x,target.y].join('/')
    if(intent!==key){reset();intent=key}
    const reason=trailIssue(state,r,h,target)
    if(reason==='closed')return 'The route is closed. Choose a different crossing.'
    if(reason)return reason==='occupied'?'A creature occupies the destination. Clear it or retry later.':'The trail is blocked. Try another approach.'
  }
  return {reset,observe}
}
