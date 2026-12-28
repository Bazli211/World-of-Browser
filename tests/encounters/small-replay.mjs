import {legacy as asOld,historical} from '../forge/compare.mjs'
// Run after building Standard and generating the four controls with small.mjs.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {modules} from './stops.mjs'
import {cases,digest,walk} from './small.mjs'
import {Room} from '../../host/large/room.mjs'
import {client} from '../large/client.mjs'
import {steer} from '../../src/steering.ts'

const e=await modules()
const script=readFileSync('Standard.html','utf8').split('<script>')[1]
const m=Function(script.split('modules["app"]=')[0]+'\nreturn modules')()
const b=Object.assign({},m.engine,m.frontier,m.regions,m.trails,m['persistence/codec'])
const folder=process.argv[2]
assert(folder,'Pass the directory of pinned portable controls')

async function resume(raw,attack){
  const w=await e.decode(raw),h=e.player(w),r=w.regions[1],travel=w.regions[0].id
  let copy=await b.decode(raw),checks=0,loads=0
  const watch=e.trailWatch(),positions=[]
  assert.equal(historical(await e.encode(w)),raw)
  const start=w.tick
  while(h.regionId===r.id&&w.tick<1200){
    const dt=w.tick-start
    if(dt%61===0||dt===34||dt===36){
      const saved=await b.encode(copy)
      assert.equal(saved,await e.encode(w))
      copy=await b.decode(saved)
      loads++
    }
    b.ground(copy.regions[1]).router.evict()
    if(h.move<=w.tick+1){
      const next={...w,tick:w.tick+1}
      assert.deepEqual(steer(next,r,h,{travel,attack:true}),
        {...steer(next,r,h,{travel,attack:false}),attack:true})
      checks++
    }
    const fx=e.tick(w,{travel,attack})
    assert.deepEqual(b.tick(copy,{travel,attack}),fx)
    const other=b.player(copy)
    assert.deepEqual([h.x,h.y,h.regionId,h.hp],[other.x,other.y,other.regionId,other.hp])
    if(h.regionId===r.id){
      e.signpost(r,h)
      b.signpost(copy.regions[1],other)
      assert.equal(watch.observe(w,undefined,travel),undefined)
      if(dt<55)positions.push([w.tick,h.x,h.y,h.hp])
    }
  }
  assert.equal(h.regionId,travel)
  assert.equal(h.falls,0)
  const final=await e.encode(w)
  assert.equal(final,await b.encode(copy))
  return {start,home:w.tick,checks,loads,steps:w.tick-start,save:digest(final),positions}
}

// Hosted clients may only request destinations inside the visible pages.
async function hosted(raw,goal,restart){
  let room,clients
  const joinBoth=async data=>{
    const w=await e.decode(data)
    room=new Room(w,undefined,true)
    clients=[0,1].map(i=>client(room,i,w.tick*100))
    for(const c of clients)c.poll(w.tick*100)
  }
  await joinBoth(raw)
  const trace=[],watch=e.trailWatch()
  for(let n=1;n<=250;n++){
    if(restart&&[2,9,17].includes(n))await joinBoth(await e.encode(room.w))
    const now=(room.w.tick+1)*100
    clients.forEach((c,i)=>c.poll(now,{input:{ctx:c.state.view.ctx,n,...(i?{}:{walk:1}),a:i?{dx:0,dy:0,attack:false}:{goal}}}))
    assert(room.step(now))
    const h=e.player(room.w)
    assert.equal(watch.observe(room.w,goal),undefined)
    trace.push([room.w.tick,h.x,h.y,h.hp])
    assert.equal(h.falls,0)
    if(!e.dist(h,goal))return {trace,save:digest(await e.encode(room.w))}
  }
  assert.fail('Hosted walk did not reach '+JSON.stringify(goal))
}

for(const c of cases){
  for(const key of ['before','paused']){
    const raw=readFileSync(join(folder,c.seed+'-'+key+'.json'),'utf8')
    assert.equal(digest(raw),c[key])
    for(const attack of [true,false]){
      const r=await resume(raw,attack)
      const {result}=await walk(b,await b.decode(raw),attack)
      assert.equal(result.save,r.save)
      assert(!result.warning&&!result.falls)
      if(!attack&&key==='before')assert.equal(result.kills,0)
      console.log('G24_REPLAY',JSON.stringify({seed:c.seed,key,attack,...r}))
    }
    const goal={x:c.x-12,y:94}
    const first=await hosted(raw,goal,false)
    assert.deepEqual(await hosted(raw,goal,true),first)
    console.log('G24_ROOM',JSON.stringify({seed:c.seed,key,goal,...first}))
  }
}
