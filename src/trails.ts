import { player, region } from './engine.ts'
import type { World } from './engine.ts'
import { dist, spec, ground, reachable } from './regions.ts'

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
  return intro+'<h3>Basin trails · '+count+' / '+marked.length+'</h3><p>Walk across a bridge, through a pass and on to Sun Spire. Each place you reach gets a check mark.</p>'+sites.map((s,i)=>{
    if(s.kind==='gate')return ''
    const action=!dist(h,s)?'Here':reachable(r,s,h)?btn('trail-'+i,'Walk'):'Closed'
    return '<div class="row"><div><b>'+(h.notes?.visited.includes(s.id)?'✓ ':'')+html(s.name)+'</b><small>'+html(s.kind)+' · '+s.x+', '+s.y+'</small></div>'+action+'</div>'
  }).join('')
}
