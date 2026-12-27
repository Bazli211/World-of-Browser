// Re-run the review cohort. A sign already recorded in the journal is not
// evidence of a second arrival. Observe the actual position on both legs.
import assert from 'node:assert/strict'
import {modules,fresh} from '../stops.mjs'
import {run} from '../transitions.mjs'

const e=await modules()
function roundTrip(w,attack){
  const h=e.player(w),r=w.regions[1],watch=e.trailWatch()
  const goal=e.ground(r).sites.find(s=>s.name==='Sun Spire')
  const start=w.tick,kills=h.kills,falls=h.falls,level=h.level
  let entry=0,sign=0,home=0,warning
  while(w.tick<start+5000){
    const a=!entry?{travel:r.id}:sign?{travel:w.regions[0].id,attack}:{goal,attack}
    e.tick(w,a)
    if(h.falls!==falls)break
    if(h.regionId!==r.id){
      if(entry){assert.equal(h.regionId,w.regions[0].id);home=w.tick;break}
      continue
    }
    if(!entry){entry=w.tick;continue}
    e.signpost(r,h)
    if(!sign&&!e.dist(h,goal)){sign=w.tick;watch.reset();continue}
    warning=watch.observe(w,a.goal,a.travel)
    if(warning)break
  }
  const ok=Boolean(sign&&home&&!warning&&h.falls===falls&&(attack||h.kills===kills))
  return {start,entry,level,attack,sign,home,warning,kills:h.kills-kills,falls:h.falls-falls,ok}
}
const mode=process.argv[2]
assert(['mixed','repeat','turn'].includes(mode))
const rows=[]
for(let seed=801;seed<=824;seed++){
  if(mode==='repeat'){
    const w=fresh(e,seed,256)
    const first=roundTrip(w,true)
    const raw=await e.encode(w),restored=await e.decode(raw)
    assert.equal(await e.encode(restored),raw)
    const second=roundTrip(restored,false)
    rows.push({seed,first,second,ok:first.ok&&second.ok})
  }else for(const pattern of mode==='turn'?['return','jitter']:[10,'near','tap6',5,20])
    rows.push(await run(e,seed,pattern))
}
for(const r of rows)console.log('G23_COHORT',mode,JSON.stringify(r))
assert.equal(rows.length,{mixed:120,repeat:24,turn:48}[mode])
assert(rows.every(r=>r.ok))
