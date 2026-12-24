import assert from 'node:assert/strict'
import {createWorld,install,switchHero,tick} from '../../src/engine.ts'
import {stageRegion} from '../../src/generated.ts'
import {landscape} from '../../src/landscape.ts'
import {bundled} from '../../src/regions.ts'

export const seeds=[...Array.from({length:24},(_,i)=>i+1),20261224,4294967294]
export function basin(seed,{p=landscape(seed),quiet=true,terrain={}}={}){
  const w=createWorld(seed,'Arden',0,0),map=structuredClone(bundled)
  map.id='wob.frontier'
  map.region={id:p.id,name:'Basin',biome:'forest',capacity:16,width:40,height:20,
    camps:[{x:5,y:10},{x:29,y:10}],species:[],pool:['wob.base:mossling','wob.base:nightwing','wob.base:briar-wolf'],
    layout:Array.from({length:20},(_,i)=>i===0||i===19?'#'.repeat(40):'#'+'.'.repeat(38)+'#')}
  const d=stageRegion(w,install(w,map),{...p,...terrain},true)
  for(let i=0;i<2048&&!d.slice();i++){}
  const r=d.commit()
  if(quiet){
    for(const hero of w.heroes.slice(1))hero.mode='dormant'
    for(const a of w.regions)for(const b of a.beasts)Object.assign(b,{hp:0,spawn:100000})
  }
  assert.ok(switchHero(w,{name:'Kara',race:1,affinity:1},'auto'))
  return {w,r,h:w.heroes[0],p}
}
export function across(p){
  const [n,c]=p.sites.filter(s=>s.kind==='bridge')
  const y=Math.floor((n.y+c.y)/2)
  return [{x:200,y},{x:799,y}]
}
export function straight(x,delay=0,routing=false,seed=21){
  const {w,r,h}=basin(seed,{terrain:{objective:{x,y:8},routing}})
  let entered,deadline,furthest=0,arrival=0,returnOrder,opportunities=0
  while(w.tick<2000){
    const before=h.regionId,able=h.move<=w.tick+1
    tick(w)
    if(h.regionId!==r.id){
      if(entered)return {entered,deadline,opportunities,furthest,arrival,returnOrder,returned:w.tick}
      continue
    }
    if(!entered){entered=w.tick;deadline=h.nextTrip+=delay}
    if(h.journey&&!returnOrder)returnOrder=w.tick
    if(!returnOrder&&before===r.id&&w.tick%3===0&&able)opportunities++
    furthest=Math.max(furthest,h.x)
    if(h.x===x&&h.y===8)arrival||=w.tick
  }
  assert.fail('Did not return')
}
