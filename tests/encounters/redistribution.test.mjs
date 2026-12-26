import test from 'node:test'
import assert from 'node:assert/strict'
import {modules,fresh,saved} from './stops.mjs'
import {returnSite} from '../../src/patrol.ts'
import {closeCrossings} from '../../src/generated.ts'
const e=await modules()
test('One ordinary deadline, same relocation for a player, guest or autonomous hunter',async()=>{
  const raw=saved('road-55'),w=await e.decode(raw),h=e.player(w),r=w.regions[1]
  const b=r.beasts[3],start=[...r.ranges],home={x:start[3]%256,y:start[3]>>8}
  while(!b.spawn&&w.tick<200)e.tick(w,{attack:true})
  assert.equal(b.spawn,r.clock+34)
  assert.equal(h.kills,1)
  const due=b.spawn
  while(r.clock<due-1)e.tick(w,{attack:true})
  const copy=await e.decode(await e.encode(w))
  e.tick(w,{attack:true});e.tick(copy,{attack:true})
  assert.equal(await e.encode(copy),await e.encode(w))
  assert(!b.spawn&&b.hp>0&&e.landing(r,b))
  assert(e.dist(b,h)>6&&e.dist(b,home)>6&&e.reachable(r,b,home))
  assert.equal(h.kills,1)
  assert.deepEqual(r.ranges,start)
  const choose=actor=>returnSite(r,b,q=>e.landing(r,q)&&!e.occupant(r,q),[actor])
  const remote=choose(h)
  assert.deepEqual(choose({...h,id:4,mode:'auto'}),remote)
  assert.deepEqual(choose({...h,id:2,mode:'auto',owned:false}),remote)
  assert(e.dist(remote,home)>6)
  assert(e.dist(choose({...h,mode:'dormant'}),home)<=5)
})
test('Closed terrain, projectile paths and a fully occupied range never authorize a bad spawn',()=>{
  const w=fresh(e,207,256),r=w.regions[1],h=e.player(w),b=r.beasts[3]
  Object.assign(h,{regionId:r.id,x:36,y:8})
  const index=e.ground(r)
  closeCrossings(w,r,index.sites.filter(s=>s.kind==='bridge').map(s=>s.id))
  const can=q=>e.landing(r,q)&&!e.occupant(r,q)
  let seen=new Set()
  for(let i=0;i<100;i++){
    r.rng=Math.imul(0x9e3779b1,i+1)>>>0
    const q=returnSite(r,b,can,[h])
    if(q){
      assert(e.reachable(r,q,b)&&e.dist(q,h)>6)
      seen.add(q.x+q.y*256)
      r.bolts=[{path:[q]}]
      assert.notDeepEqual(returnSite(r,b,can,[h]),q)
      r.bolts=[]
    }
  }
  assert(seen.size>10)
  let attempts=0
  assert.equal(returnSite(r,b,()=>{attempts++;return false},[h]),undefined)
  assert(attempts>0&&attempts<=32)
})
