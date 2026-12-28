// The test-only module gets a separate instance of E.2 with one local probe.
// Fail closed if any of the reference rules change.
import {registerHooks} from 'node:module'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {bundled} from '../../src/regions.ts'
const url=new URL('../../src/engine.ts?reference',import.meta.url).href
const hook=registerHooks({load(id,ctx,next){
  const module=next(id,ctx)
  if(id!==url)return module
  // The E.2 engine predates both host transactions and Standard ranges.
  // Strip both opt-in hooks, then require the original pinned bytes.
  const source=String(module.source).replace(/^.*\/\/ @(?:host|basin)\r?\n/gm,'')
  // Reconstruct the sealed E.2 source for the hash check. Only the two
  // schema names are adapted when running its independent forge logic.
  const frozen=source.replace(/^import .*reinforcement.*\n/m,'')
    .replaceAll('reinforcement','blade').replaceAll('v:4,civ','v:3,civ')
    .replace('export const atCamp=homeWorkshop','export const atCamp=(r:Region,h:Hero)=>dist(h,camp(r,h.homeCamp))<=1')
    .replace(/  }else if\(cmd==='forge'\).*\n.*\n.*!atCamp.*\n/,
      "  }else if(!atCamp(r,h))return false\n  else if(cmd==='forge'&&h.ore>=3&&h.blade<3){h.ore-=3;h.blade++}\n")
  assert.equal(createHash('sha256').update(frozen).digest('hex'),'7dcc8983159c03e0cff34f1e53783075c657e10989b5fd20d0f8b4d406155e67')
  return {...module,source:'export const observed=new Map()\n'+frozen.replaceAll('blade','reinforcement').replaceAll('v:3,civ','v:4,civ').replace('const fx:Effect[]=r.id===view?visible:[]','$&;observed.set(r.id,fx)')}
}})
const engine=await import(url)
hook.deregister()
export function pair(seed=21,apart=false){
  const w=engine.createWorld(seed,'Rowan',0,0)
  engine.install(w,bundled)
  assert(engine.switchHero(w,{name:'Mira',race:1,affinity:1},'auto'))
  assert(engine.switchHero(w,{id:1},'auto'))
  if(apart)for(let t=0;t<50;t++)direct(w,{},t<30?{travel:bundled.region.id}:{})
  return w
}
export function direct(w,a={},b={},orders=[]){
  engine.observed.clear()
  for(const [id,cmd] of orders)engine.command(w,w.heroes[id-1],cmd)
  const lead=engine.tick(w,a,new Map([[4,b]]))
  return {lead,all:[...engine.observed]}
}
export function compare(w,reference,all,expected){
  // JSON covers all persistent simulation fields including expedition state.
  if(JSON.stringify(w)!==JSON.stringify(reference))assert.deepEqual(JSON.parse(JSON.stringify(w)),JSON.parse(JSON.stringify(reference)))
  assert.deepEqual(all,expected)
}
export function checkLocal(w,id,entities){
  const h=w.heroes[id-1],r=w.regions.find(r=>r.id===h.regionId)
  const near=o=>o.x>=0&&o.y>=0&&o.x<r.width&&o.y<r.height&&
    Math.abs((o.x>>5)-(h.x>>5))<=1&&Math.abs((o.y>>5)-(h.y>>5))<=1
  const heroes=w.heroes.filter(o=>o.regionId===r.id&&o.mode!=='dormant'&&near(o)&&
    !w.duels.some(d=>d.fighters.some(f=>f.id===o.id))).map(o=>'h'+o.id)
  r.beasts.forEach((b,i)=>{if(!b.spawn&&near(b))heroes.push('b'+i)})
  assert.deepEqual(Object.keys(entities).sort(),heroes.sort())
}
