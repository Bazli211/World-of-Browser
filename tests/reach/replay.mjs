import {legacy as asOld,historical} from '../forge/compare.mjs'
import {old as o,storage,reference} from '../terrain/reference.mjs'
import * as c from '../../src/engine.ts'
const {bundled}=await reference('regions')
const {stagePack,decode:rcRead}=storage
const variant='C1.1'
import {decode} from '../../src/storage.ts'
import {paged} from '../../tests/terrain/pages.mjs'
import fen from '../../content/packs/reedwater.json' with {type:'json'}
import moon from '../../content/packs/moonrise.json' with {type:'json'}
import way from '../../content/packs/wayfarer.json' with {type:'json'}
import assert from 'node:assert/strict'
let total=0,reloads=0,kills=0,visits=0
for(let seed=25;seed<=40;seed++){
 let a=o.createWorld(seed,'Tyr',seed%2,seed%4)
 o.install(a,fen);o.install(a,bundled)
 a=stagePack(stagePack(a,moon),way)
 assert.ok(o.switchHero(a,{name:'Mira',race:1-seed%2,affinity:(seed+1)%4},'auto'))
 assert.ok(o.switchHero(a,{id:1},'auto'))
 for(const i of [0,3]){
  const h=a.heroes[i]
  Object.assign(h,{level:12,points:11,mastery:12})
  assert.ok(o.command(a,h,'fury'))
  for(const n of ['lance','wave','edge','storm'])assert.ok(o.command(a,h,'learn:wob.base:'+n))
  for(const [k,n] of ['lance','wave','storm','edge'].entries())assert.ok(o.command(a,h,'slot:'+k+':wob.base:'+n))
 }
 const cache=paged(['warm','reverse','cold','evict'][seed%4])
 let b=decode(JSON.stringify(a))
 cache.world(b)
 function action(i,t){
  let h=a.heroes[i],r=a.regions.find(x=>x.id===h.regionId)
  let target=[1,0,2,0][(Math.floor(t/150)+(i?2:0))%4]
  let move=r===a.regions[target]?{prey:(seed+t%61)%r.beasts.length}:{travel:a.regions[target].id}
  return {...move,attack:true,slot:(t+i)%3,burst:t%11===0}
 }
 for(let t=0;t<1200;t++){
   const f=action(0,t),g=action(3,t)
   let ae=o.tick(a,{...f},new Map([[4,{...g}]])),be=c.tick(b,f,new Map([[4,g]]))
   assert.deepEqual(be,ae)
   assert.equal(JSON.stringify(a)===JSON.stringify(asOld(b)),true,'seed '+seed+' tick '+t)
   total++
   if(t%100===99){const s=JSON.stringify(b);assert.deepEqual(rcRead(JSON.stringify(asOld(b))),a);b=decode(s);cache.world(b);reloads++}
 }
 for(const i of [0,3]){kills+=a.heroes[i].kills;visits+=a.heroes[i].visits}
}
assert.deepEqual([total,reloads,kills,visits],[19200,192,1781,256])
console.log(JSON.stringify({variant,total,reloads,kills,visits}))
