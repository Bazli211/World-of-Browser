import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const use=name=>import(pathToFileURL(resolve(name)))
// Prospective F05-E case. Compare reader-only restoration with region replacement.
const {landscape}=await use('src/landscape.ts')
const {createWorld,install,switchHero}=await use('src/engine.ts')
const {bundled}=await use('src/regions.ts')
function basin(seed){
 const p=landscape(seed,128,128),w=createWorld(seed,'Arden',0,0),map=structuredClone(bundled)
 install(w,bundled)
 map.id='wob.frontier'
 map.region={id:p.id,name:'Basin',biome:'forest',capacity:16,width:40,height:20,
    camps:[{x:5,y:10},{x:29,y:10}],species:[],pool:['wob.base:mossling'],
    layout:Array.from({length:20},(_,i)=>i===0||i===19?'#'.repeat(40):'#'+'.'.repeat(38)+'#')}
 map.requires[bundled.id]=1
 map.link.from=bundled.region.id
 map.link.exit={x:18,y:8}
 const stage=stageRegion(w,install(w,map),p,true)
 while(!stage.slice()){}
 const r=stage.commit()
 assert.ok(switchHero(w,{name:'Kara',race:1,affinity:1},'auto'))
 return {p,w,r}
}
const {stageRegion}=await use('src/generated.ts')
const {tick}=await use('src/engine.ts')
const {reader}=await use('src/regions.ts')
const rows=[]
for(const seed of [1,21,53,77,99,101,20261225,4294967295]){
 const {w,p}=basin(seed)
 const hero=v=>v.heroes[0]
 while(w.tick<450&&hero(w).regionId!==bundled.region.id)tick(w)
 assert.equal(hero(w).journey,p.id)
 const snapshot=JSON.stringify(w),from=JSON.parse(snapshot),control=JSON.parse(snapshot)
 const s=stageRegion(from,from.regions[2],p)
 while(!s.slice()){}
 s.commit()
 control.regions[2][reader]=basin(seed).r[reader]
 const intent=v=>[hero(v).journey,hero(v).exploration.target]
 const row={seed,at:w.tick,before:intent(w),after:intent(from),nextTrip:hero(w).nextTrip,firstMoveDifference:null,normalEntry:null,replacedEntry:null}
 // Counterfactual only. The plan, all gate links and closures are identical here.
 const fixed=JSON.parse(snapshot),fs=stageRegion(fixed,fixed.regions[2],p)
 while(!fs.slice()){}
 fs.commit()
 for(const [j,h] of fixed.heroes.entries()){
   h.journey=w.heroes[j].journey
   h.exploration.target=w.heroes[j].exploration.target
 }
 assert.equal(JSON.stringify(fixed),snapshot)
 row.matchedSteps=0
 for(let step=0;step<800;step++){
   const fx=tick(w)
   assert.deepEqual(tick(control),fx)
   assert.equal(JSON.stringify(w),JSON.stringify(control))
   assert.deepEqual(tick(fixed),fx)
   assert.equal(JSON.stringify(w),JSON.stringify(fixed))
   row.matchedSteps++
   tick(from)
   const a=hero(w),b=hero(from)
   if(!row.firstMoveDifference&&(a.x!==b.x||a.y!==b.y||a.regionId!==b.regionId))row.firstMoveDifference=w.tick
   if(a.regionId===p.id)row.normalEntry??=w.tick
   if(b.regionId===p.id)row.replacedEntry??=w.tick
 }
 rows.push(row)
}
console.log(JSON.stringify(rows,null,2))
