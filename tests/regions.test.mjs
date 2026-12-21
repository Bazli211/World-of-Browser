import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,install,player,tick,region,switchHero} from '../src/engine.ts'
import {spec,open,VALE,bundled,catalogue,gates,nextStep,camp} from '../src/regions.ts'
import {decode,load,save,legacySlots,slots} from '../src/storage.ts'
import original from './fixtures/vale-v1.json' with {type:'json'}
const migrate=()=>decode(JSON.stringify(original))
const fresh=()=>createWorld(3024,'Sora',0,1)
const step=(w,n,cmd={})=>{for(let i=0;i<n;i++)tick(w,cmd)}
const pack=()=>structuredClone(bundled)
const reach=bundled.region.id
test('v1 real save retains every legacy field, both crowns, terrain, controller states and in-flight target',()=>{
  const w=migrate(),r=region(w)
  assert.equal(w.v,3);assert.equal(r.id,VALE)
  for(const k of ['seed','tick','crowns','news'])assert.deepEqual(w[k],original[k])
  for(const k of ['terrain','rng','beasts','patches'])assert.deepEqual(r[k],original[k])
  for(const [i,h] of original.heroes.entries())for(const [k,v] of Object.entries(h))assert.deepEqual(w.heroes[i][k],v)
  for(const [i,b] of original.bolts.entries())for(const [k,v] of Object.entries(b))assert.deepEqual(r.bolts[i][k],v)
  assert.deepEqual(w,decode(JSON.stringify(w)))
  const raw=JSON.stringify({rev:8,world:JSON.stringify(original)})
  const db=new Map([[legacySlots[0],raw]])
  const store={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
  assert.deepEqual(load(store).w,w)
  assert.equal(db.size,1)
  save(store,w);save(store,w)
  assert.equal(db.get(legacySlots[0]),raw);assert.ok(db.get(slots[1]))
})
test('registration is additive, resolves stable IDs and rejects duplicate and incompatible packs atomically',()=>{
  const w=migrate(),before=structuredClone(w.regions[0])
  const newRegion=install(w,bundled)
  assert.deepEqual(w.regions[0],before)
  assert.equal(region(w).width,35);assert.equal(newRegion.width,29)
  const registry=catalogue(w.regions)
  for(const id of [VALE,reach,'wob.base:fire','wob.base:human','wob.ember:imp'])assert.ok(registry.definitions.has(id))
  const snapshot=structuredClone(w)
  assert.throws(()=>install(w,bundled))
  assert.deepEqual(w,snapshot)
  for(const mutate of [
    p=>p.api=9,p=>p.requires['wob.base']=2,p=>p.requires['unavailable.maps']=1,p=>p.link.from='missing:place',
    p=>p.link.entry.x=0,p=>p.link.exit.y=0,p=>p.region.layout[0]='.',p=>p.region.width=3,p=>p.region.capacity=401,
    p=>p.region.name='<script>',p=>p.region.pool.push('unknown:id'),p=>p.region.species[0].glyph='   ',
    p=>p.region.species[0].id=reach,p=>p.region.layout[8]='#'.repeat(29),p=>p.execute='code'
  ]){
    const a=fresh(),copy=structuredClone(a),p=pack()
    mutate(p)
    assert.throws(()=>install(a,p))
    assert.deepEqual(a,copy)
  }
})
test('manual travel follows walkable gates, preserves identity and resumes after saving abroad',()=>{
  const w=fresh(),h=player(w)
  install(w,pack())
  const originalId=w.worldId,terrain=[...region(w).terrain]
  tick(w,{travel:'missing:id'})
  assert.equal(h.regionId,VALE)
  tick(w,{travel:reach});assert.equal(h.regionId,VALE)
  step(w,25,{travel:reach})
  assert.equal(h.regionId,reach);assert.equal(h.visits,1)
  assert.equal(region(w).clock,Math.floor(26/4)+1)
  const v=decode(JSON.stringify(w))
  assert.equal(v.worldId,originalId)
  assert.ok(open(region(v),player(v)))
  assert.ok(nextStep(region(v),player(v),camp(region(v),0)))
  step(v,3,{travel:VALE})
  assert.equal(player(v).regionId,VALE)
  assert.deepEqual(region(v).terrain,terrain)
  assert.equal(player(v).id,h.id)
})
test('a former player travels, earns XP, survives a reload and can be reclaimed away from The Vale',()=>{
  let w=fresh()
  install(w,bundled)
  switchHero(w,{name:'Ayla',race:1,affinity:0},'auto')
  for(let i=0;i<800&&w.heroes[0].regionId===VALE;i++)tick(w)
  assert.equal(w.heroes[0].regionId,reach)
  const kills=w.heroes[0].kills
  step(w,440)
  assert.ok(w.heroes[0].kills>kills)
  w=decode(JSON.stringify(w))
  const before=structuredClone(w.heroes[0])
  assert.equal(before.regionId,reach)
  assert.ok(switchHero(w,{id:1},'dormant'))
  assert.deepEqual(player(w),{...before,mode:'active'})
  const dormant=structuredClone(w.heroes.find(h=>h.name==='Ayla'))
  step(w,700)
  assert.equal(dormant.mode,'dormant');assert.deepEqual(w.heroes[dormant.id-1],dormant)
})
test('foreign coordinates, bad links and invalid regional saves cannot rotate snapshots',()=>{
  const w=fresh()
  install(w,pack())
  const db=new Map(),store={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
  save(store,w)
  const before=new Map(db)
  for(const f of [w=>w.regions.pop(),w=>w.regions[1].width++,w=>w.regions[1].pack.api++,
    w=>w.regions[1].pack.link.entry.x=0,w=>w.regions[1].beasts[0].x=31,w=>w.regions[1].terrain[2]='x',
    w=>w.regions[1].pack=null,w=>w.regions[1].id=VALE,w=>w.heroes[1].regionId='nowhere']){
    const bad=structuredClone(w)
    player(bad).regionId=reach
    Object.assign(player(bad),bundled.link.entry)
    f(bad);assert.throws(()=>save(store,bad));assert.deepEqual(db,before)
  }
})
test('an independently named third pack can attach to another expansion',()=>{
  const w=fresh()
  install(w,bundled)
  const third=JSON.parse(JSON.stringify(pack()).replaceAll('wob.ember','demo.ice').replace('Ember Reach','White Pass'))
  third.link.from=reach;third.link.exit={x:10,y:8};third.region.biome='frost'
  third.requires[bundled.id]=bundled.version
  install(w,third)
  assert.equal(gates(w.regions,reach).length,2)
  assert.equal(spec(decode(JSON.stringify(w)).regions[2]).name,'White Pass')
})
