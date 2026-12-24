// Small generated basin. Stage the real Moonrise definition through the pack
// API before replacing the authored placeholder with the v2 reader.
import {createWorld,install,tick} from '../../src/engine.ts'
import {stageRegion,closeCrossings} from '../../src/generated.ts'
import {landscape} from '../../src/landscape.ts'
import {stagePack} from '../../src/storage.ts'
import {bundled} from '../../src/regions.ts'
import {arrive} from '../../src/exploration.ts'
import moon from '../../content/packs/moonrise.json' with {type:'json'}
import assert from 'node:assert/strict'

export function island(seed=21,{read,howler=true,east=false}={}){
  const p=landscape(seed,128,128),map=structuredClone(bundled)
  const spans=p.sites.filter(s=>s.kind==='bridge')
  const bridges=spans.map(s=>s.id),y=spans[0].y,site={x:70,y}
  map.id='wob.frontier'
  map.region={id:p.id,name:'Basin',width:80,height:40,biome:'forest',capacity:16,
    camps:[east?site:{x:5,y:10},{x:29,y:10}],species:[],pool:['wob.base:mossling'],
    layout:Array.from({length:40},(_,i)=>!i||i===39?'#'.repeat(80):'#'+'.'.repeat(78)+'#')}
  let w=createWorld(seed,'Ira',0,0)
  install(w,map)
  if(howler){
    const addon=structuredClone(moon)
    addon.requires[map.id]=1
    Object.assign(addon.bosses[0],{region:p.id,...site})
    w=stagePack(w,addon)
  }
  for(const h of w.heroes.slice(1))h.mode='dormant'
  const terrain=read?{...p,read:(x,y)=>read(x,y,p.read(x,y))}:p
  const stage=stageRegion(w,w.regions[1],terrain,true)
  while(!stage.slice()){}
  const r=stage.commit()
  for(const region of w.regions)for(const b of region.beasts)if(!b.boss)Object.assign(b,{hp:0,spawn:99999})
  return {p,w,r,h:w.heroes[0],boss:r.beasts[16],bridges,site}
}

export function defeat({w,r,h,boss,site}){
  Object.assign(h,{regionId:r.id,x:69,y:site.y})
  arrive(w,h)
  boss.hp=1
  tick(w,{prey:boss.id,attack:true})
  assert.deepEqual([r.clock,boss.spawn,boss.hp,h.kills,h.mastery],[1,601,0,1,1])
}

export function due(scene,closed=3){
  const {w,r,boss,bridges}=scene
  closeCrossings(w,r,bridges.slice(0,closed))
  const quiet=!w.heroes.some(a=>a.mode!=='dormant'&&a.regionId===r.id)
  const deadline=boss.spawn
  while(r.clock<deadline-1||quiet&&w.tick%4!==3)tick(w)
  assert.deepEqual([r.clock,boss.spawn,boss.hp],[deadline-1,deadline,0])
  return deadline
}

export function ambush({w,r,h,site,bridges},closed=3){
  Object.assign(h,{regionId:r.id,x:74,y:site.y,hp:1})
  arrive(w,h)
  Object.assign(r.beasts[0],{x:75,y:site.y,hp:1,spawn:0,move:0,strike:0})
  closeCrossings(w,r,bridges.slice(0,closed))
}
