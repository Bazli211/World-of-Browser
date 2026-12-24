import {encode,decode as load} from '../../src/persistence/codec.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {validateGenerated} from '../../src/persistence/validate.ts'
import {basin} from '../navigation/fixtures.mjs'
import {landscape} from '../../src/landscape.ts'
import {install,tick} from '../../src/engine.ts'
import {stageRegion} from '../../src/generated.ts'
import {reader} from '../../src/regions.ts'
import {decode} from '../../src/storage.ts'

function sample(){
  return basin(21,{p:landscape(21,128,128),quiet:false})
}

test('E1 share the Classic rules without migrating, populating or mutating a generated snapshot',()=>{
  const {w,r}=sample()
  for(let t=0;t<300;t++)tick(w)
  function freeze(value){
    if(value&&typeof value==='object'){
      for(const child of Object.values(value))freeze(child)
      Object.freeze(value)
    }
  }
  const before=JSON.stringify(w),source=r[reader]
  freeze(w)
  validateGenerated(w)
  assert.equal(r[reader],source)
  assert.equal(JSON.stringify(w),before)
  assert.throws(()=>decode(before))
})

test('E1 validate the placeholder graph and actual gate landings on two generated regions',async()=>{
  const {w,r}=sample()
  // Install the child on the original small map, as expansion authors do.
  const parent=r.pack,copy=structuredClone(parent)
  copy.id='wob.east'
  const plan=landscape(21,129,131,copy.id)
  Object.assign(copy.region,{name:'Second Basin',id:plan.id})
  copy.requires[parent.id]=1
  Object.assign(copy.link,{from:r.id,exit:{x:18,y:8}})
  const staticMaps=structuredClone(w)
  Object.assign(staticMaps.regions[1],{width:40,height:20,terrain:parent.region.layout})
  const child=install(staticMaps,copy)
  staticMaps.regions[1]=r
  const stage=stageRegion(staticMaps,child,plan,true)
  while(!stage.slice()){}
  const other=stage.commit()
  validateGenerated(staticMaps)
  assert.equal(JSON.stringify(await load(await encode(staticMaps))),JSON.stringify(staticMaps))
  // A walkable placeholder cell may be a generated wall.
  const previous=other.pack.link.exit
  let wall
  for(let y=1;y<19;y++)for(let x=1;x<39;x++)if(r[reader](x,y)==='#')wall={x,y}
  assert.ok(wall)
  other.pack.link.exit=wall
  assert.throws(()=>validateGenerated(staticMaps),/camp or gate/)
  other.pack.link.exit=previous
  delete other.pack.requires[parent.id]
  assert.throws(()=>validateGenerated(staticMaps),/parent region/)
})

test('E1 reject damaged generated and mixed content without granting missing fields or changing ownership',()=>{
  const cases=[
    s=>s.w.heroes[1].owned=true,s=>s.w.heroes[1].mode='dormant',
    s=>s.w.heroes[0].points++,s=>s.w.heroes[0].regionId='missing',
    s=>delete s.w.heroes[0].skill,s=>delete s.w.heroes[0].exploration,
    s=>delete s.w.heroes[0].life,s=>delete s.w.duels,s=>s.w.civ.v=2,
    s=>s.w.regions[0].terrain.pop(),s=>s.r.terrain.push('raster'),s=>delete s.r[reader],
    s=>s.r.pack.region.layout[0]='.',s=>s.w.content.reverse(),
    s=>Object.assign(s.w.heroes[0],{regionId:s.r.id,x:87,y:1,exploration:{recent:[s.w.regions[0].id,s.r.id],target:'',stays:[]}}),
    s=>Object.assign(s.r.beasts[0],{x:87,y:1})
  ]
  for(const alter of cases){
    const scene=sample()
    alter(scene)
    const before=JSON.stringify(scene.w)
    assert.throws(()=>validateGenerated(scene.w),String(alter))
    assert.equal(JSON.stringify(scene.w),before)
  }
})

import {checks} from '../../tools/persistence/invariants.mjs'
import {readFileSync} from 'node:fs'
test('E1 current simulation checks stay aligned with protected Classic source',()=>{
  assert.equal(readFileSync('src/persistence/invariants.ts','utf8').replaceAll('\r\n','\n'),checks())
})
