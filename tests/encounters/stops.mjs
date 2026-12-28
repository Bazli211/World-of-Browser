import {legacy as asOld,historical} from '../forge/compare.mjs'
// Run with the pinned G.2 source for the negative controls. Other tests
// import the same input traces and exercise the current engine directly.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
export const cases=[
  [207,256,'hollow',803],[118,256,'hollow',775],[118,256,'pass-0',591],
  [118,1000,'spire',2123],[17,256,'spire',1335]
]
export const roadSeeds=[201,204,207,210,213,216,219,222]
export const saved=name=>readFileSync(new URL('Rowan-207-'+name+'.wob.json',import.meta.url),'utf8')
export async function modules(root='.'){
  const load=file=>import(pathToFileURL(resolve(root,'src/'+file+'.ts')))
  return Object.assign({},...await Promise.all(['engine','regions','frontier','trails','persistence/codec'].map(load)))
}
export function fresh(e,seed,size){
  const d=e.prepareFrontier(seed,size,'Rowan',0,0)
  while(!d.stage.slice()){}
  return d.finish()
}
export function follow(e,w,site,attack,stop=true){
  const r=w.regions[1],h=e.player(w),watch=e.trailWatch(),goal=e.ground(r).sites.find(t=>t.id.endsWith(':'+site))
  let reached=h.notes?.visited.includes(goal.id)?w.tick:0,entered=h.regionId===r.id?w.tick:0
  const record=()=>({tick:w.tick,entered,reached,x:h.x,y:h.y,kills:h.kills,falls:h.falls})
  while(w.tick<12000){
    const input=!entered?{travel:r.id}:reached?{travel:w.regions[0].id,attack}:{goal,attack}
    e.tick(w,input)
    if(h.regionId!==r.id){
      if(entered){
        assert.equal(h.regionId,w.regions[0].id)
        assert(reached)
        return {...record(),home:true}
      }
      continue
    }
    entered||=w.tick
    e.signpost(r,h)
    if(!reached&&!e.dist(h,goal)){reached=w.tick;watch.reset();continue}
    const warning=watch.observe(w,input.goal,input.travel)
    if(warning&&stop)return {...record(),warning}
  }
  return record()
}
export function road(e,w){
  const h=e.player(w),r=w.regions[1]
  while(w.tick<100&&h.regionId!==r.id)e.tick(w,{travel:r.id})
  while(w.tick<200&&h.x!==36)e.tick(w,{dx:1})
  assert.deepEqual([h.x,h.y,w.tick,h.level,h.xp,h.kills],[36,8,55,1,0,0])
  let first3=0
  const slots={}
  for(let i=1;i<=6000;i++){
    const live=r.beasts.map(b=>!b.spawn),before=h.kills
    e.tick(w,{attack:true})
    assert(h.x===36&&h.y===8)
    if(h.level>=3)first3||=i
    if(before!==h.kills){
      const deaths=r.beasts.filter((b,j)=>live[j]&&b.spawn)
      if(deaths.length===1)slots[deaths[0].id]=(slots[deaths[0].id]??0)+1
    }
  }
  let xp=h.xp
  for(let level=1;level<h.level;level++)xp+=e.needed({level})
  return {seed:w.seed,level:h.level,kills:h.kills,xp,gold:h.gold,falls:h.falls,first3,slots}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  assert(process.env.WOB_G2,'Set WOB_G2 to the 86e7e28 checkout')
  const e=await modules(process.env.WOB_G2),now=await modules()
  for(const [seed,size,site,tick] of cases){
    const w=fresh(e,seed,size),report=follow(e,w,site,seed!==17)
    assert(report.warning&&report.tick===tick&&!report.falls)
    if(seed===207)assert.equal(await e.encode(w),saved('return-803'))
    console.log('G21_STOP',seed,size,site,report)
    // Transfer the exact stopped state, including the live pursuit.
    const raw=await e.encode(w),copy=await now.decode(raw)
    assert.equal(historical(await now.encode(copy)),raw)
    const result=follow(now,copy,site,seed!==17)
    console.log('G21_RESCUE',seed,site,size,result)
    assert(result.home&&!result.falls&&!result.warning)
    if(seed===17)assert.equal(result.kills,0)
  }
  const again=follow(e,await e.decode(saved('return-803')),'hollow',true)
  assert(again.warning&&again.tick===828)
  const stationary=road(e,await e.decode(saved('road-55')))
  assert.deepEqual([stationary.xp,stationary.level,stationary.gold,stationary.slots],[788,9,141,{3:49}])
  console.log('G21_ROAD_CONTROL',JSON.stringify(stationary))
}
