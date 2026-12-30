// Reuse the owner's already-disclosed independent seeds. Sky sends no inputs.
import {start} from '../runes/world.mjs'
import {switchHero,tick} from '../../src/engine.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const keep=h=>[h.soul.id,h.level,h.xp,h.ore,h.reinforcement,h.build]
for(let seed=2701;seed<=2724;seed++)for(const race of [0,1]){
 let w=start(race,false,seed,256)
 const checkpoints=[],initial=w.heroes[0].soul.id
 assert(switchHero(w,{name:'Sky',race:1-race,affinity:0},'auto'))
 let seam,home,full
 for(let t=1;t<=12000;t++){
  const h=w.heroes[0],place=h.regionId,x=h.x>>5,y=h.y>>5
  tick(w,{})
  if(place===h.regionId&&place==='wob.frontier:basin'&&(h.x>>5!==x||h.y>>5!==y))seam??=t
  if(seam&&h.regionId===w.regions[0].id)home??=t
  if(h.reinforcement===3)full??=t
  if(t===1500||t===5000||t===12000){
   const raw=await encode(w);w=await decode(raw)
   assert((await encode(w))===raw)
   checkpoints.push([t,createHash('sha256').update(raw).digest('hex')])
  }
 }
 const h=w.heroes[0],saved=structuredClone(keep(h))
 assert(h.soul.id===initial&&Object.keys(h.build.ranks).length&&h.reinforcement===3&&seam&&home&&!h.falls)
 assert(switchHero(w,{id:h.id},'auto'))
 assert.deepEqual(keep(w.heroes[0]),saved)
 console.log(JSON.stringify({seed,race,seam,home,full,checkpoints,saved,falls:h.falls}))
}
