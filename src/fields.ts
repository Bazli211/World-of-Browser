// One bounded local-clock effect per walkable tile. Never rewrite a map.
import { key, open, only, bounded, ensure } from './regions.ts'
import type { XY } from './regions.ts'
import type { Region, World, Hero } from './engine.ts'

export type Field=XY & {kind:string,end:number,owner:number}
export const limit=32
const kinds=['burn','chill','root','push','steam','mud','flare']
export function checkFields(w:World,r:Region){
  const seen=new Set<number>()
  ensure(Array.isArray(r.fields)&&r.fields.length<=limit)
  for(const f of r.fields){
    only(f,'kind end owner x y')
    ensure(open(r,f)&&!seen.has(key(r,f))&&kinds.includes(f.kind)&&bounded(f.end,r.clock+1,r.clock+24))
    ensure(bounded(f.owner,1,w.heroes.length)&&w.heroes[f.owner-1].mode!=='dormant')
    seen.add(key(r,f))
  }
}
export function inscribe(r:Region,p:XY,h:Hero,kind:string){
  if(!open(r,p)||!kinds.includes(kind))return
  const i=r.fields.findIndex(f=>key(r,p)===key(r,f))
  if(i!==-1){
    const old=r.fields.splice(i,1)[0].kind
    const pair=[old,kind]
    if(pair.includes('burn')&&pair.includes('chill'))kind='steam'
    else if(pair.includes('root')&&pair.includes('chill'))kind='mud'
    else if(pair.includes('push')&&pair.includes('burn'))kind='flare'
  }
  if(r.fields.length===limit)r.fields.shift()
  r.fields.push({x:p.x,y:p.y,kind,end:r.clock+24,owner:h.id})
}
