import {arrive} from '../../src/exploration.ts'
import {sharedGame} from '../../host/large/standard.mjs'
import {ground,dist} from '../../src/regions.ts'
import assert from 'node:assert/strict'

// Controlled initial positions for viewport isolation and the lost-reply race.
// Keep the generated roster, life IDs, full HP, timers and actual combat.
export function fixture(kind){
  const w=sharedGame(1,256),r=w.regions[1]
  const find=id=>ground(r).sites.find(t=>t.id.endsWith(':'+id))
  const p=find('bridge-0'),a=w.heroes[0],b=w.heroes[3]
  const place=(h,v)=>Object.assign(h,{x:v.x,y:v.y,regionId:r.id})
  if(kind==='edges'){
    place(a,find('vale-gate'));place(b,find('dawn-gate'))
  }else{
    place(a,p);place(b,{x:p.x+1,y:p.y})
    const target=r.beasts.find(v=>v.x>p.x&&dist(v,p)<16)
    assert(target)
    Object.assign(target,{x:p.x+4,y:p.y})
    assert.equal(r.beasts.filter(v=>dist(v,b)<=6).length,1)
  }
  for(const h of [a,b]){h.visits++;arrive(w,h)}
  return w
}
