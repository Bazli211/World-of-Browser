import {legacy as asOld,historical} from '../forge/compare.mjs'
import {prepareFrontier,signpost} from '../../src/frontier.ts'
import {ground,dist,nextStep,occupant} from '../../src/regions.ts'
import {tick,player} from '../../src/engine.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
export async function visit(file){
  const draft=prepareFrontier(1,1000,'Rowan',0,0,false,'legacy')
  while(!draft.stage.slice()){}
  let w=draft.finish()
  let ref
  for(let i=1;i<=3093;i++){
    const h=player(w),r=w.regions[1],target=ground(r).sites.find(s=>s.name==='Sun Spire')
    const input=h.regionId!==r.id?{travel:r.id}:{goal:target,attack:true}
    // Recreate RC1's local steering decisions up to the portable fixture.
    // Pin every byte, then exercise current goal steering after import.
    if(!ref&&input.goal&&h.move<=i){
      const q=nextStep(r,h,target,v=>!!occupant(r,v))
      assert(q)
      input.dx=q.x-h.x
      input.dy=q.y-h.y
    }
    if(ref){
      // The visitor only presses Walk to reach the spire. No combat input is necessary.
      tick(ref,{goal:target})
      signpost(ref.regions[1],player(ref))
    }
    tick(w,input)
    signpost(r,h)
    if(i===300)w=await decode(await encode(w))
    if(i===3073){
      const raw=await encode(w)
      ref=await decode(raw)
      assert.equal(await encode(ref),raw)
      assert.ok(!h.notes.visited.includes(target.id))
      console.log({tick:i,position:[h.x,h.y],target,arden:w.heroes[3].trip?.phase,visited:w.heroes[3].notes?.visited})
      assert.equal(createHash('sha256').update(historical(raw)).digest('hex'),'94082acdb93169c99915f28f9d7670c3511e64f97a0635f4de23d10a5cc2265a')
      writeFileSync(file,raw)
    }
  }
  for(const world of [w,ref]){
    const h=player(world)
    assert.ok(h.notes.visited.includes('wob.frontier:spire'))
    assert.equal(h.falls,0)
    console.log({tick:world.tick,position:[h.x,h.y],falls:h.falls,visited:h.notes.visited})
  }
}
