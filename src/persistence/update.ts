// Explicit offline preview only. No pack lookup or upgrade runs on restore.
// The generation, destinations, camps and creature slots must survive intact.
import { ensure, gates, ground } from '../regions.ts'
import type { Pack } from '../regions.ts'
import { pinned } from '../extensions.ts'
import type { World } from '../engine.ts'
import { encode, decode } from './codec.ts'

function first(w:World,start:string,target:string){
  const seen=new Map([[start,'']])
  for(const [from,next] of seen)for(const g of gates(w.regions,from)){
    if(seen.has(g.to))continue
    if(g.to===target)return next||g.to
    seen.set(g.to,next||g.to)
  }
  throw Error('Missing route to '+target)
}
export async function previewMapUpdate(current:World,input:Pack,allowGateMigration=false){
  const patch=structuredClone(input)
  const world=await decode(await encode(current))
  const r=world.regions.find(a=>a.pack?.id===patch.id)
  ensure(r&&r.pack&&ground(r),'Missing generated region '+patch.id)
  const previous=r.pack
  const stable=(p:Pack)=>JSON.stringify([p.region.id,p.region.camps,p.region.capacity,p.region.pool,p.region.species])
  ensure(patch.version>previous.version&&stable(patch)===stable(previous),'Incompatible '+patch.id+' revision '+patch.version)
  ensure(allowGateMigration||JSON.stringify(patch.link)===JSON.stringify(previous.link),'Explicit gate migration required')
  const before=world.heroes.map(h=>h.exploration.target&&first(world,h.regionId,h.exploration.target))
  r.pack=patch
  world.content=pinned(world)
  const decisions=[]
  for(const [i,h] of world.heroes.entries())if(before[i]){
    const next=first(world,h.regionId,h.exploration.target)
    if(next!==before[i]){
      h.journey=next
      decisions.push({hero:h.id,reason:'first gate changed',next})
    }
  }
  // Rebuild static checks (including dependencies and surviving objectives)
  // and apply the unchanged closures against the new protected gate set.
  return {world:await decode(await encode(world)),decisions}
}
