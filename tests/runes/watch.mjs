// Observer only. Record contact at the resolver, never infer it from cooldown.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
export function hear(cb){globalThis.__contact=cb}
hear(()=>{})
registerHooks({load(url,context,next){
 const mod=next(url,context)
 if(!url.endsWith('/src/weave.ts'))return mod
 let source=String(mod.source)
 for(const [anchor,before] of [
  ['h.mastery++','globalThis.__contact("credit",h,e.seq);'],
  ['deal(h,b,Math.floor','globalThis.__contact("hit",h,c.seq,Math.floor(pool/hits.length)+Number(i<pool%hits.length));'],
  ['deal(h,target.b,4)','globalThis.__contact("hit",h,c.seq,4);'],
  ['const balance=h.soul.channel','globalThis.__contact("cast",h,h.soul.seq+1,n.cost,n.id);']
 ]){
   assert.equal(source.split(anchor).length,2)
   source=source.replace(anchor,before+anchor)
 }
 return {...mod,source}
}})
