// Loaded only by the survey process. Observe the actual decisions, including
// same-tick hits and kills which cannot be inferred from rendered positions.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
let trace
export function listen(f){trace=f}
globalThis.__survey=(...args)=>trace?.(...args)
const probes=[
  ['r.bolts.push({path,','globalThis.__survey(w,r,"shot",h,b);'],
  ['b.hp-=n','globalThis.__survey(w,r,"damage",h,b,Math.min(n,b.hp));'],
  ['h.mastery++','globalThis.__survey(w,r,"impact",h,b);'],
  ['sharedHunt(w,r,b,h)','const gold=h.gold,ore=h.ore;'],
  ['h.kills++;h.xp+=xp;reward(w,r,h)','',';globalThis.__survey(w,r,"kill",h,b,xp,h.gold-gold,h.ore-ore)'],
  ['victim.hp-=n','globalThis.__survey(w,r,"wound",victim,b,n);'],
  ['b.spawn=r.clock+10;return','globalThis.__survey(w,r,"refusal",null,b);'],
  ['const victim=nearestHero(w,r,b,actors)','', ';if(victim)globalThis.__survey(w,r,"aggro",victim,b)']
]
registerHooks({load(url,context,next){
  const result=next(url,context)
  if(!url.endsWith('/src/engine.ts'))return result
  let s=String(result.source)
  for(const [mark,before,after=''] of probes){
    assert.equal(s.split(mark).length,2,mark)
    s=s.replace(mark,before+mark+after)
  }
  return {...result,source:s}
}})
