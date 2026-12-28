import {legacy as asOld,historical} from './forge/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,player,command,trial} from '../src/engine.ts'
import {decode,stagePack} from '../src/storage.ts'
import {freshBuild} from '../src/skills.ts'
import legacy from './fixtures/f03-legacy-v2.json' with {type:'json'}
import way from '../content/packs/wayfarer.json' with {type:'json'}
const restore=w=>decode(JSON.stringify(w))
const build=()=>{
  const w=createWorld(7,'Ash',0,0)
  Object.assign(player(w),{level:11,points:10,mastery:12})
  return w
}
test('F02 save acquires only empty skill state, no refunds or duplicate points across loads',()=>{
  const w=restore(legacy)
  assert.deepEqual(asOld(w),{...legacy,v:3,civ:w.civ,skillVersion:1,regions:legacy.regions.map(r=>({...r,fields:[]})),heroes:legacy.heroes.map(h=>({...h,build:freshBuild()}))})
  assert.equal(w.crowns[0],1)
  assert.equal(w.heroes[0].skill,'wob.moonrise:tidal-bloom')
  assert.ok(command(w,w.heroes[0],'learn:wob.base:wave'))
  assert.equal(w.heroes[0].points,2)
  assert.deepEqual(restore(restore(w)),w)
  assert.ok(!command(w,w.heroes[3],'learn:wob.base:wave'))
  for(const change of [m=>delete m.skillVersion,m=>delete m.heroes[0].build,m=>m.skillVersion++,m=>m.heroes[0].points++]){
    const bad=structuredClone(w);change(bad)
    assert.throws(()=>restore(bad))
  }
})
test('levels, ranks, prerequisites, mastery, costs and loadout swaps use a single point budget',()=>{
  const w=build(),h=player(w),run=s=>command(w,h,s),learn=s=>run('learn:wob.base:'+s)
  assert.ok(!learn('storm')&&!learn('edge')&&!run('slot:0:wob.base:lance'))
  assert.ok(run('guard')&&run('power')&&learn('lance')&&learn('lance')&&learn('lance'))
  assert.equal(h.points,4)
  assert.ok(!learn('lance')&&learn('edge')&&learn('wave')&&!learn('storm'))
  assert.deepEqual(h.build.slots,['','','',''])
  assert.ok(run('fury')&&learn('storm')&&!learn('veil')&&!learn('wave')&&!run('ward'))
  assert.equal(h.points,0)
  assert.ok(run('slot:0:wob.base:lance')&&run('slot:1:wob.base:wave')&&run('slot:3:wob.base:edge'))
  assert.ok(!run('slot:1:wob.base:edge')&&!run('slot:3:wob.base:lance')&&!run('slot:4:wob.base:wave'))
  assert.ok(run('slot:1:wob.base:lance')&&run('slot:0:'))
  assert.deepEqual(h.build.slots,['','wob.base:lance','','wob.base:edge'])
  assert.deepEqual(restore(w),w)
  for(const change of [b=>b.slots[2]=b.slots[1],b=>b.slots[3]='wob.base:echo',b=>b.ranks['wob.base:lance']=4,
    b=>b.ranks['wob.base:unknown']=1,b=>b.ready['wob.base:lance']=999,b=>b.ready['wob.base:edge']=1]){
    const bad=structuredClone(w);change(player(bad).build);assert.throws(()=>restore(bad))
  }
  h.path='ward'
  assert.throws(()=>restore(w))
  const low=createWorld(1,'Ash',0,0)
  assert.ok(!command(low,player(low),'learn:wob.base:wave'))
  const d=build();Object.assign(d.heroes[1],{level:3,points:2})
  trial(d,d.heroes[1]);trial(d,player(d))
  assert.ok(!command(d,player(d),'learn:wob.base:wave'))
})
test('API 3 rejects invalid or cyclic graphs, executable keys and incompatible revisions atomically',()=>{
  const w=restore(legacy),snapshot=structuredClone(w)
  for(const change of [
    (n,t)=>t.version++,n=>n.id='wob.base:lance',n=>n.effect='script',n=>n.fn='alert(1)',n=>n.name='<b>',
    n=>n.requires=null,n=>n.requires={'wob.base:wave':4},n=>n.requires={'wob.base:wave':0},n=>n.requires={'bad.foo:root':1},
    n=>n.costs=[1,-1],n=>n.costs=[],n=>n.kind='passive',n=>n.cooldown=1,n=>n.level=1,
    n=>n.requires={[n.id]:1},n=>{n.level=9;n.requires={'wob.base:storm':1,'wob.base:veil':1}},
    (n,t)=>t.nodes.push(n),(n,t)=>{t.nodes.push({...n,id:'wob.wayfarer:x',requires:{[n.id]:1}});n.requires={'wob.wayfarer:x':1}}
  ]){
    const p=structuredClone(way);change(p.tree.nodes[0],p.tree)
    assert.throws(()=>stagePack(w,p));assert.deepEqual(w,snapshot)
  }
  const next=stagePack(w,way),before=structuredClone(next)
  for(const change of [n=>n.costs=[1,1],n=>n.id+='z',n=>n.requires={},n=>n.cooldown++]){
    const p=structuredClone(way);p.version++;change(p.tree.nodes[0])
    assert.throws(()=>stagePack(next,p));assert.deepEqual(next,before)
  }
  const named=structuredClone(way);named.version++;named.tree.nodes[0].name='Breeze'
  const v2=stagePack(next,named)
  assert.equal(v2.addons.at(-1).tree.nodes[0].name,'Breeze')
  const extended=stagePack(build(),way)
  for(const id of ['wob.base:wave','wob.base:echo','wob.wayfarer:tide'])
    assert.ok(command(extended,player(extended),'learn:'+id))
  assert.ok(command(extended,player(extended),'slot:0:wob.wayfarer:tide'))
  assert.deepEqual(restore(extended),extended)
})
