import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,tick,switchHero,player,command,trial,install} from '../src/engine.ts'
import {load,save,slots,oldSlots,decode,stagePack} from '../src/storage.ts'
import {events,record} from '../src/civ.ts'
import {bundled} from '../src/regions.ts'
import old from './fixtures/f03-legacy-v2.json' with {type:'json'}
const fresh=(seed=1)=>createWorld(seed,'Sky',0,0)
const run=(w,n)=>{while(n-->0)tick(w,{})}
const reload=w=>decode(JSON.stringify(w))
function replay(w,n=1200){
  const a=structuredClone(w),b=reload(w)
  run(a,n);run(b,n);assert.deepEqual(a,b)
}
test('one political close per completed day, including saves on either side',()=>{
  const w=fresh()
  run(w,599);assert.equal(w.civ.day,0);replay(w)
  tick(w);assert.equal(w.civ.day,1);replay(w)
  const {civ,v,...world}=reload(old)
  assert.equal(v,3);assert.deepEqual(civ.log,[]);assert.equal(civ.day,Math.floor(old.tick/600))
  assert.deepEqual(world.crowns,old.crowns)
})
test('legacy recovery is explicit, bad versions and oversized migration leave all slots untouched',()=>{
  const raw=JSON.stringify({rev:1,world:JSON.stringify(old)})
  const db=new Map([[oldSlots[0],raw]]),store={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
  assert.equal(load(store).fallback,false)
  db.set(slots[1],'{')
  const before=new Map(db)
  assert.ok(load(store).fallback);assert.deepEqual(db,before)
  const w=load(store).w;save(store,w)
  assert.equal(db.get(oldSlots[0]),raw)
  assert.throws(()=>save(store,{...w,extra:'x'.repeat(450000)}))
  assert.throws(()=>reload({...old,extra:'x'.repeat(450000)}))
  assert.deepEqual(load(store).w,w)
  for(const edit of [c=>c.day++,c=>c.v++,c=>c.members.pop(),c=>c.realms[0].food=100,c=>c.sites[0].tier=2]){
    const b=structuredClone(w);edit(b.civ);assert.throws(()=>reload(b))
  }
})
test('two lifetime commissions preserve all eight owned slots in either order',()=>{
  for(const early of [true,false]){
    const w=createWorld(1,'Juno',0,0)
    if(early)run(w,1200)
    for(let i=1;i<8;i++)assert.ok(switchHero(w,{name:'Sky'+i,race:0,affinity:0},'dormant'))
    if(!early)run(w,1200)
    assert.equal(w.heroes.length,12)
    assert.equal(w.heroes.filter(h=>h.owned).length,8)
    const captains=w.heroes.filter(h=>w.civ.members[h.id-1].origin!==-1)
    assert.equal(captains.length,2)
    assert.equal(new Set(w.heroes.map(h=>h.name)).size,12)
    for(const h of captains){
      assert.equal(h.level,1);assert.equal(h.points,0)
      assert.equal(switchHero(w,{id:h.id},'auto'),false)
    }
    assert.equal(switchHero(w,{name:'Last',race:0,affinity:1},'auto'),false)
    assert.deepEqual(reload(w),w)
    const bad=structuredClone(w);bad.heroes[captains[0].id-1].owned=true
    assert.throws(()=>reload(bad))
    run(w,2400);assert.equal(w.heroes.length,12)
    for(const h of captains)assert.ok(h.level>=3&&Object.keys(h.build.ranks).length)
  }
})
