import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,install,tick} from '../../src/engine.ts'
import {stagePack} from '../../src/storage.ts'
import {stageRegion} from '../../src/generated.ts'
import {landscape} from '../../src/landscape.ts'
import {ground,landing,live,occupant} from '../../src/regions.ts'
import moon from '../../content/packs/moonrise.json' with {type:'json'}
import ember from '../../content/packs/ember.json' with {type:'json'}

// Author a small legal staging area. Keep the pack API and existing maps intact.
function setup(seed){
  const w=createWorld(seed,'Ira',0,3),map=structuredClone(ember)
  map.id='wob.frontier'
  Object.assign(map.region,{id:map.id+':basin',name:'Basin',capacity:16,width:40,height:34,
    camps:[{x:5,y:10},{x:29,y:10}],species:[],pool:['wob.base:mossling','wob.base:nightwing','wob.base:briar-wolf'],
    layout:Array.from({length:34},(_,i)=>i===0||i===33?'#'.repeat(40):'#'+'.'.repeat(38)+'#')})
  install(w,map)
  return w
}
function finish(d){
  for(let i=0;i<2048;i++)if(d.slice())return d.commit()
  assert.fail(d.status)
}
test('missing and disconnected pages leave the incumbent world intact, retry matches a clean load',()=>{
  const w=setup(21),old=w.regions[1],raw=JSON.stringify(w)
  const p=landscape(21),control=setup(21)
  assert.throws(()=>stageRegion(w,w.regions[0],p,true),/region/)
  const bad=stageRegion(w,old,{...p,page(x,y){
    const b=p.page(x,y)
    // Cut every bridge while preserving each mandatory tile.
    if(x===17)for(let i=0;i<32;i++)b[i*32] = 35
    return b
  }},true)
  assert.throws(()=>finish(bad),/Unreachable required site/)
  assert.throws(()=>bad.commit(),/unavailable/)
  let missing=true
  const draft=stageRegion(w,old,{...p,page:(x,y)=>missing&&x===31&&y===31?undefined:p.page(x,y)},true)
  for(let i=0;i<1030;i++)assert.equal(draft.slice(),false)
  assert.match(draft.status,/1023\/2048/)
  assert.throws(()=>draft.commit(),/unavailable/)
  assert.equal(w.regions[1],old)
  assert.equal(JSON.stringify(w),raw)
  missing=false
  const r=finish(draft)
  finish(stageRegion(control,control.regions[1],p,true))
  assert.equal(JSON.stringify(w),JSON.stringify(control))
  assert.equal(r.beasts.length,16)
  assert.ok(r.beasts.every(b=>landing(r,b)&&!occupant(r,b,b)))
  assert.ok(p.sites.every(s=>ground(r).same(s)))
  const h=w.heroes[0]
  Object.assign(h,ember.link.exit)
  tick(w,{travel:p.id})
  assert.deepEqual([h.regionId,h.x,h.y],[p.id,14,8])
  for(const dx of [1,-1]){
    const end=dx===1?32:14
    for(let i=0;i<65&&h.x!==end;i++)tick(w,{dx})
    assert.deepEqual([h.x,h.y],[end,8])
  }
  for(let i=0;i<4&&h.regionId===p.id;i++)tick(w,{travel:ember.link.from})
  assert.equal(h.regionId,ember.link.from)
})

test('forced population rebuilds on irregular terrain preserve every slot and spawn on reachable land',()=>{
  let placements=0
  for(let seed=1;seed<=32;seed++){
    const w=setup(seed),p=landscape(seed,128+seed*3,236-seed)
    const r=finish(stageRegion(w,w.regions[1],p,true))
    const due=r.beasts.map(b=>b.id)
    for(let i=1;i<=10;i++){
      for(const b of r.beasts)Object.assign(b,{hp:0,spawn:i})
      for(let j=0;j<4;j++)tick(w)
      assert.equal(r.clock,i)
      assert.deepEqual(r.beasts.map(b=>b.id),due)
      assert.ok(r.beasts.every(b=>b.hp>0&&!b.spawn&&landing(r,b)&&!occupant(r,b,b)))
      placements+=r.beasts.length
    }
  }
  assert.equal(placements,5120)
})

function pair(failAt){
  const addon=structuredClone(moon),p=landscape(28,145,128)
  const {y}=p.sites.find(s=>s.kind==='bridge')
  addon.requires['wob.frontier']=1
  Object.assign(addon.bosses[0],{region:'wob.frontier:basin',x:31,y})
  addon.bosses.push({...addon.bosses[0],x:32,id:'wob.moonrise:stag',name:'Dusk Stag'})
  const w=stagePack(setup(28),addon)
  let reads=0,active=false
  const r=finish(stageRegion(w,w.regions[1],{...p,read(x,y){
    if(active&&++reads===failAt)return
    return p.read(x,y)
  }},true))
  for(const b of r.beasts)Object.assign(b,{hp:0,spawn:b.boss?1:200,move:90,strike:90})
  for(const b of r.beasts.slice(0,4))Object.assign(b,{x:31+(b.id>>1),y,spawn:0,hp:16})
  for(let i=0;i<3;i++)tick(w)
  active=true
  if(failAt){
    const raw=JSON.stringify(w)
    assert.throws(()=>tick(w),/unavailable terrain/)
    assert.equal(JSON.stringify(w),raw)
    assert.equal(w.regions[1],r)
    active=false
  }
  const fx=tick(w)
  assert.equal(r.clock,1)
  for(const b of r.beasts.slice(16)){
    assert.deepEqual([b.spawn,b.hp,b.x,b.y],[0,180,b.id+15,y])
    assert.equal(occupant(r,b),b)
  }
  assert.equal(live(r).length,6)
  assert.ok(live(r).every(b=>!occupant(r,b,b)))
  return {reads,raw:JSON.stringify(w),fx}
}
test('both occupied lairs at x=31/32 return alone, with full rollback at each terrain read',()=>{
  const {reads,raw,fx}=pair(0)
  assert.ok(reads>=8)
  for(let i=1;i<=reads;i++){
    const retry=pair(i)
    assert.equal(retry.raw,raw)
    assert.deepEqual(retry.fx,fx)
  }
  console.log('Twin lair retries',reads)
})
