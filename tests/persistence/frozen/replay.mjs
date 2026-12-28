import {legacy as asOld,historical} from '../../forge/compare.mjs'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const use=name=>import(pathToFileURL(resolve(name)))
// F05-E review fixture. Only import trusted local test adapters.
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
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
const canonical=value=>JSON.stringify(value,(_,v)=>v && typeof v==='object'&&!Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
const expected=JSON.parse(readFileSync(new URL('./gate.json',import.meta.url),'utf8'))
const base=process.argv[2]==='--baseline'
const adapter=process.argv[2]==='--adapter' && process.argv[3] ? await use(process.argv[3]):null
if(!base&&!adapter&&process.argv.length>2)throw Error('Usage: node replay.mjs [--baseline | --adapter <trusted-grid-test.mjs>]')
const results=[]
for(const ref of expected){
  const {seed}=ref,{w,p}=basin(seed)
  while(w.tick<ref.at)tick(w)
  assert.equal(w.heroes[0].journey,p.id)
  const before=canonical(w)
  const input=basin(seed).w
  while(input.tick<ref.at)tick(input)
  assert.equal(canonical(input),before)
  let loaded
  if(adapter){
    loaded=await adapter.roundTrip(input)
    assert.notEqual(input,loaded)
    assert.notEqual(input.heroes[0],loaded.heroes[0])
    assert.notEqual(input.regions[2][reader],loaded.regions[2][reader])
    assert.equal(canonical(input),before,'save mutated the original world')
  }else{
    loaded=JSON.parse(JSON.stringify(input))
    loaded.regions[2][reader]=basin(seed).r[reader]
  }
  assert.equal(typeof loaded.regions[2][reader],'function')
  assert.ok(canonical(loaded)===before,'state differs immediately on seed '+seed)
  const digest=createHash('sha256').update(canonical(asOld(w))+'\n')
  let entry
  for(let step=1;step<=800;step++){
    const fx=tick(w),other=tick(loaded)
    assert.deepEqual(other,fx,'effect mismatch seed '+seed+' tick '+w.tick)
    const state=canonical(w)
    assert.ok(canonical(loaded)===state,'state mismatch seed '+seed+' tick '+w.tick)
    digest.update(canonical(fx)+'\n'+canonical(asOld(w))+'\n')
    if(w.heroes[0].regionId===p.id)entry??=w.tick
  }
  assert.equal(entry,ref.normalEntry)
  results.push({seed,at:ref.at,entry,steps:800,sha256:digest.digest('hex')})
}
if(!base)assert.deepEqual(results,JSON.parse(readFileSync(new URL('./expected.json',import.meta.url),'utf8')))
console.log(JSON.stringify(results,null,2))
