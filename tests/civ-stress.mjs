// Exercise the real loader, pack staging and rotating slots at maximum roster and faction count.
import assert from 'node:assert/strict'
import {expanded} from './world-chain.mjs'
import {stagePack,save,load,decode,slots} from '../src/storage.ts'
import {switchHero,tick,region} from '../src/engine.ts'
import {open,gates} from '../src/regions.ts'
import {audit} from '../src/civ.ts'
import {factionPack} from './faction-pack.mjs'
for(const branches of [true,false]){
  let w=expanded(2026,branches)
  for(let i=0;i<6;i++){
    assert.ok(switchHero(w,{name:'Reed'+i,race:i%2,affinity:i%4},'auto'))
    w=stagePack(w,factionPack(i))
  }
  const db=new Map(),store={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
  const limit=branches?600000:60000
  let bytes=0,chars=0,politics=0,war=0,turns=0
  const reached=w.regions.map(()=>false)
  audit.close=books=>{
    books.forEach(({open,earned,paid,overflow,received,sent},f)=>{
      const a=w.civ.realms[f]
      assert.deepEqual([a.food,a.wood],open.map((v,i)=>v+earned[i]-paid[i]-overflow[i]+(i?0:received-sent)))
    })
  }
  for(let i=1;i<=limit;i++){
    tick(w,{})
    if(i%600===0){
      for(const h of w.heroes){
        assert.ok(open(region(w,h),h))
        reached[w.regions.indexOf(region(w,h))]=true
      }
      for(const p of w.civ.pairs)if(p.war)war=Math.max(war,i-p.war.start)
      const raw=JSON.stringify(w)
      bytes=Math.max(bytes,Buffer.byteLength(raw));chars=Math.max(chars,raw.length)
      politics=Math.max(politics,Buffer.byteLength(JSON.stringify(w.civ)))
      if(i%6000===0){
        save(store,w)
        const prior=w;w=load(store).w;assert.deepEqual(prior,w);turns++
      }else w=decode(raw)
    }
  }
  delete audit.close
  for(const r of w.regions)for(const g of gates(w.regions,r.id))assert.ok(open(w.regions.find(d=>d.id===g.to),g.arrival))
  assert.ok(reached.every(Boolean)&&war<3000&&w.civ.log.length===64&&w.heroes.length===12&&w.crowns.length===26)
  assert.ok(slots.every(k=>db.has(k)))
  assert.equal(w.heroes.filter(h=>h.owned).length,8)
  console.log({branches,bytes,chars,politics,war,turns,tick:w.tick,occupied:w.crowns.filter(Boolean).length})
}
