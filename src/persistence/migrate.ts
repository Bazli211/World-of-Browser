// No publicly shipped generated predecessor exists. This named rehearsal
// uses a manifest alias and explicit {hero, gate} records at version zero.
import { ensure, only } from '../regions.ts'
import type { World } from '../engine.ts'

export function fromSynthetic(w:World){
  ensure(Array.isArray(w.heroes)&&w.heroes.length<=12&&Array.isArray(w.regions)&&w.regions.length<=8)
  const destinations=new Set(w.regions.map(r=>r.id))
  for(const [i,h] of w.heroes.entries()){
    const v=h as any
    ensure(!Object.hasOwn(v,'journey')&&v.id===i+1)
    only(v.onward,'hero gate')
    ensure(v.onward.hero===v.id&&(v.onward.gate===''||destinations.has(v.onward.gate)),'Unknown legacy traveller or gate')
    const body=Object.fromEntries(Object.entries(v).map(([k,value])=>k==='onward'?['journey',v.onward.gate]:[k,value]))
    w.heroes[i]=body as typeof h
  }
}
