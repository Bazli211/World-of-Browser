import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const use=name=>import(pathToFileURL(resolve(name)))
// F05-E review fixture. Only import trusted local test adapters.
const {landscape}=await use('src/landscape.ts')
const {createWorld,install,switchHero}=await use('src/engine.ts')
const {bundled}=await use('src/regions.ts')
export function basin(seed=1,width=128,height=128){
 const p=landscape(seed,width,height),w=createWorld(seed,'Arden',0,0),map=structuredClone(bundled)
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
