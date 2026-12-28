// Compare a warm engine with an independently reloaded, cold standalone game.
// Keep the input outside both worlds, as the two controllers would do.
import assert from 'node:assert/strict'
import {historical} from '../../forge/compare.mjs'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {modules} from '../stops.mjs'

const html=readFileSync('Standard.html','utf8')
const m=Function(html.split('<script>')[1].split('modules["app"]=')[0]+'\nreturn modules')()
const bundle=Object.assign({},m.engine,m.frontier,m.regions,m.trails,m['persistence/codec'])
const e=await modules()

async function check(name,delay){
  const raw=readFileSync(new URL('rowan-809-'+name+'.wob.json',import.meta.url),'utf8')
  const w=await e.decode(raw),h=e.player(w),r=w.regions[1]
  let copy=await bundle.decode(raw)
  const migrated=await e.encode(w)
  assert.equal(historical(migrated),raw)
  assert.equal(await bundle.encode(copy),migrated)
  const gate=w.regions[0].id,site=e.ground(r).sites.find(p=>p.name==='Sun Spire')
  const goal={x:site.x,y:site.y},watch=e.trailWatch()
  const start=w.tick,kills=h.kills,falls=h.falls,hp=h.hp
  const hash=createHash('sha256'),positions=[],reloads=[]
  let sign=0,entry=h.regionId===r.id?w.tick:0,home=0,evictions=0
  while(w.tick-start<5000){
    const idle=w.tick-start<delay
    const cmd=idle?{}:!entry?{travel:r.id}:sign?{travel:gate}:{goal}
    if((w.tick-start)%37===0||w.tick>=1809&&w.tick<=1817){
      bundle.ground(copy.regions[1]).router.evict()
      evictions++
    }
    const fx=e.tick(w,cmd)
    assert.deepEqual(bundle.tick(copy,structuredClone(cmd)),fx)
    const other=bundle.player(copy)
    assert.deepEqual([other.regionId,other.x,other.y,other.hp],[h.regionId,h.x,h.y,h.hp])
    assert.equal(h.kills,kills)
    assert.equal(h.falls,falls)
    hash.update(JSON.stringify([w.tick,h.x,h.y,h.hp,h.regionId,fx]))
    if(h.regionId!==r.id){
      if(entry){assert.equal(h.regionId,gate);home=w.tick;break}
      continue
    }
    if(!entry){entry=w.tick;continue}
    e.signpost(r,h)
    bundle.signpost(copy.regions[1],other)
    if(!delay&&start===1809&&w.tick<=1916)positions.push([w.tick,h.x,h.y,h.hp])
    if(!sign&&!e.dist(h,goal)){sign=w.tick;watch.reset()}
    else if(!idle)assert.equal(watch.observe(w,cmd.goal,cmd.travel),undefined,'Unexpected warning at '+w.tick)
    if([1810,1811,1813,1817,1900,sign,sign+43].includes(w.tick)){
      const saved=await bundle.encode(copy)
      assert.equal(saved,await e.encode(w))
      copy=await bundle.decode(saved)
      reloads.push(w.tick)
    }
  }
  assert(sign&&home&&reloads.length===7)
  assert.equal(await e.encode(w),await bundle.encode(copy))
  console.log('G23_REPLAY',JSON.stringify({start,delay,entry,hp,sign,home,evictions,reloads,digest:hash.digest('hex'),positions}))
}
await check('first-1669',0)
for(const delay of [0,5,12,25])await check('quiet-1809',delay)
