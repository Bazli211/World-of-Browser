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
  let world:World|undefined,intent='',observed=-1
  let starter=false,previous=-1,reverse=-1
  const state={idle:0,recent:[] as number[]}
  function reset(){
    world=undefined;intent='';observed=previous=reverse=-1;starter=false
    state.idle=state.recent.length=0
  }
  function observe(w:World,goal?:XY,route?:string){
    const r=region(w),h=player(w)
    const target=route?gates(w.regions,r.id).find(g=>g.to===route):goal
    const index=ground(r)
    // Standing on a gate is not arrival until the region changes.
    if(!target||!index||(!route&&!dist(h,target))){reset();return}
    const key=[h.id,h.falls,r.id,target.x,target.y,route].join('/')
    if(world!==w||intent!==key){reset();world=w;intent=key}
    if(observed===w.tick)return
    observed=w.tick

    // Match the gate axis in steer. Small Basin and legacy local paths
    // have no starter axis. Point walks never change axis on promotion.
    const small=r.width===128&&r.height===128&&r.id==='wob.frontier:basin'
    const vertical=!!route&&h.level===1&&!!index.router&&!small&&(!!r.ranges||r.width>256)
    const tile=h.y*r.width+h.x,history=state.recent
    const turn=starter&&!vertical
    starter=vertical
    // A promotion earns no time. Only consider a turn from the newest
    // tile, allowing the single cooldown sample between walking steps.
    if(turn&&state.idle<=1&&previous===history.at(-1))reverse=0
    if(reverse>=0&&tile!==previous){
      if(tile!==history.at(-2-reverse))reverse=-1
      else if(++reverse===3){
        // Three consecutive reverse steps distinguish a real retrace from
        // a two- or three-tile loop. Keep the traversed part in walk order.
        history.splice(0,history.length-3)
        history.reverse()
        reverse=-1
      }
    }
    previous=tile
    const reason=trailIssue(state,r,h,target)
    if(!state.idle)reverse=turn?0:-1
    if(reason==='closed')return 'The route is closed. Choose a different crossing.'
    if(reason)return reason==='occupied'?'A creature occupies the destination. Clear it or retry later.':'The trail is blocked. Try another approach.'
  }
  return {reset,observe}
}
