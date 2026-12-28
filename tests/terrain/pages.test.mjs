import {legacy as asOld,historical} from '../forge/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,old,shot,compare,storage} from './reference.mjs'
import {paged} from './pages.mjs'
import {tile,key,open,neighbours,reader,flood,nextStep} from '../../src/regions.ts'
import * as current from '../../src/engine.ts'
import {decode} from '../../src/storage.ts'
import {expanded} from '../world-chain.mjs'
import moon from '../../content/packs/moonrise.json' with {type:'json'}
import way from '../../content/packs/wayfarer.json' with {type:'json'}
const modes=['cold','warm','reverse','evict']

test('B5 clipped corner, queue and full connectivity are independent of page order',()=>{
  const authored=fresh().regions[1],start=authored.pack.link.entry
  const baseline=flood(authored,start)
  for(const mode of modes){
    const cache=paged(mode),r=structuredClone(authored),stats={peak:0}
    cache.attach(r)
    if(mode==='reverse')assert.deepEqual(cache.sequence,[5,4,3,2,1,0])
    if(mode==='warm')assert.deepEqual(cache.sequence,[0,1,2,3,4,5])
    if(mode==='cold')assert.equal(cache.metrics.loads,0)
    Object.defineProperty(r,'terrain',{get(){assert.fail('bypassed pages')}})
    const now=performance.now(),seen=flood(r,start,undefined,stats).seen,ms=performance.now()-now
    assert.deepEqual(seen,baseline.seen)
    const visited=seen.reduce((a,b)=>a+b,0)
    assert.ok(stats.peak>0&&stats.peak<=visited&&visited<=3840)
    assert.ok(cache.metrics.reads<=1+4*visited)
    if(mode==='evict')assert.ok(cache.metrics.evictions>0&&cache.metrics.residentPeak===1)
    else assert.equal(cache.metrics.loads,6)
    console.log('B5 metrics',JSON.stringify({mode,visited,queue:stats.peak,...cache.metrics,ms:+ms.toFixed(3)}))
    for(let y=0;y<r.height;y++)for(let x=0;x<r.width;x++){
      const p={x,y}
      assert.equal(tile(r,p),authored.terrain[y][x])
      assert.deepEqual(neighbours(r,p),neighbours(authored,p))
    }
    assert.deepEqual(nextStep(r,start,{x:76,y:24}),{x:4,y:24})
  }
})
test('B5 isolated virtual coordinates beyond 16 bits never allocate a global queue',()=>{
  const reads=[],r={id:'test.large:edge',width:1000,height:1000,[reader](x,y){reads.push([x,y]);return '.'}}
  for(const x of [31,63])for(const vertical of [true,false]){
    const p=i=>vertical?{x:500,y:i}:{x:i,y:500}
    for(const [a,b] of [[x,x+1],[x+1,x]]){
      assert.equal(open(r,p(a)),true)
      assert.ok(neighbours(r,p(a)).some(v=>v.x===p(b).x&&v.y===p(b).y))
    }
  }
  assert.equal(key(r,{x:999,y:999}),999999)
  assert.equal(tile(r,{x:999,y:999}),'.')
  const count=reads.length
  assert.equal(open(r,{x:999,y:1000}),false)
  assert.equal(open(r,{x:1000,y:999}),false)
  assert.throws(()=>flood(r,{x:999,y:999}),/queue/)
  assert.equal(reads.length,count)
})
test('B5 paged routes, gate travel, field expiry and in-flight saves match every RC2 tick',()=>{
  for(const mode of modes){
    const w=fresh(),cache=paged(mode),pair=compare(w,fresh(current),cache.world)
    for(let i=1;i<=305;i++){
      pair.step(i<=12?{travel:w.regions[1].id}:i===305?{travel:w.regions[0].id}:{dx:i<=158?1:-1,attack:true})
      if([69,133,183,247].includes(i))pair.reload()
    }
    assert.equal(old.player(w).kills,15)
    assert.ok(cache.metrics.reads>0)
    const start=shot(30,30,34,34),r=old.region(start)
    r.fields.push({x:32,y:32,owner:1,kind:'chill',end:r.clock+4})
    const other=compare(start,decode(JSON.stringify(start)),cache.world)
    other.step({prey:0})
    other.reload()
    for(let i=0;i<5;i++)other.step()
    assert.deepEqual([old.player(start).kills,r.fields.length,r.bolts.length],[1,0,0])
  }
})
test('B5 both eight-region networks, Moonrise and Wayfarer keep autonomous outcomes',()=>{
  for(const branch of [true,false]){
    const raw=JSON.stringify(asOld(expanded(2026,branch)))
    const w=storage.stagePack(storage.stagePack(storage.decode(raw),moon),way)
    const pair=compare(w,decode(JSON.stringify(w)),paged('evict').world)
    for(let i=1;i<=1250;i++){
      pair.step()
      if(i%300===0)pair.reload()
    }
    assert.ok(w.heroes[0].visits>0)
    assert.ok(w.heroes.length>4,'autonomous captain placement')
    assert.ok(w.regions[0].beasts.some(b=>b.boss))
  }
})
test('B5 guest crosses a gate during a crown duel, both seats continue across reload',()=>{
  const w=fresh(),[lead,challenger]=w.heroes
  assert.ok(old.switchHero(w,{name:'Mira',race:1,affinity:1},'auto'))
  assert.ok(old.switchHero(w,{id:1},'auto'))
  Object.assign(w.heroes[3],w.regions[1].pack.link.exit)
  for(const h of [lead,challenger])Object.assign(h,{level:3,points:2})
  assert.ok(old.trial(w,lead))
  assert.ok(old.trial(w,challenger))
  const pair=compare(w,decode(JSON.stringify(w)),paged('reverse').world)
  pair.step({attack:true},new Map([[4,{travel:w.regions[1].id}]]))
  assert.equal(w.duels.length,1)
  assert.equal(w.heroes[3].regionId,w.regions[1].id)
  pair.reload()
  for(let i=0;i<250;i++)pair.step({attack:true},new Map([[4,{attack:true,dx:1}]]))
  assert.equal(w.duels.length,0)
  pair.reload()
})
