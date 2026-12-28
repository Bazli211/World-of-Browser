// Compare all committed steps. Keep the network poll schedule separate.
import assert from 'node:assert/strict'
import {historical} from '../forge/compare.mjs'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {frontier} from '../../host/large/world.mjs'
import {Room} from '../../host/large/room.mjs'
import {client} from './client.mjs'
import {compare,direct,checkLocal} from './oracle.mjs'
import {command,maxHP} from '../../src/engine.ts'
import {arrive} from '../../src/exploration.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import {ground} from '../../src/regions.ts'
import {project} from '../../host/large/view.mjs'
const json=JSON.stringify
function start(seed,layout,flip){
  const w=frontier(seed,128),r=w.regions[1]
  const [a,b]=flip?[w.heroes[3],w.heroes[0]]:[w.heroes[0],w.heroes[3]]
  function enter(h,q){
    Object.assign(h,{regionId:r.id,x:q.x,y:q.y})
    arrive(w,h)
  }
  if(layout==='apart'){
    enter(a,r.pack.link.entry)
    enter(b,ground(r).sites.find(s=>s.x>=96))
  }
  if(layout==='regions'||layout==='arena')enter(b,r.pack.link.entry)
  if(layout==='arena'){
    if(flip){
      const rival=w.heroes[1]
      Object.assign(rival,{level:3,points:2})
      rival.hp=maxHP(rival)
      assert(command(w,rival,'trial'))
    }
    assert(command(w,a,'trial'))
  }
  return w
}
export async function trace(seed,layout,flip){
  const room=new Room(start(seed,layout,flip)),ref=start(seed,layout,flip),hash=createHash('sha256')
  const clients=[client(room,0),client(room,1)]
  let checkpoints=0,views=0,arena=0
  function poll(i,t,a){
    const c=clients[i],s=room.seats[i]
    const packet=c.send(t,{input:c.state?{n:t,ctx:c.state.view.ctx,a}:null})
    const raw=Buffer.from(json(packet))
    const wire=(t/5+i)%2===0?gunzipSync(gzipSync(raw,{level:1})):raw
    const v=c.accept(JSON.parse(wire)).view
    if(!v.area.arena)checkLocal(ref,s.id,v.entities)
    else assert.equal(Object.keys(v.pages).length,0)
    assert.deepEqual(v,project(room,s))
    views++
  }
  for(const i of [0,1])poll(i,0)
  let actions=[]
  try{
    for(let t=1;t<=1200;t++){
      if(t%5===1){
        actions=[0,1].map(i=>{
          const sign=(Math.floor((t-1)/20)+i+Number(flip))%2?1:-1
          return {dx:sign,dy:0,attack:true}
        })
        for(const i of [0,1])poll(i,t,actions[i])
      }
      // A gate, fall or duel ending cancels that seat's held input until the next sample.
      const [a,b]=room.seats.map((s,i)=>s.held?actions[i]:{})
      if(ref.duels.some(d=>d.fighters.some(f=>[1,4].includes(f.id))))arena++
      const {all}=direct(ref,a,b)
      assert(room.step(t))
      compare(room.w,ref,room.lastEffects,all)
      if(t%100===0){
        const old=room.w,raw=await encode(old)
        room.w=await decode(raw)
        assert.notEqual(room.w,old)
        assert.equal(json(room.w)===json(ref),true)
        assert.equal(await encode(room.w),raw)
        hash.update(historical(raw))
        checkpoints++
      }
    }
    for(const i of [0,1])poll(i,1201,actions[i])
    assert.equal(checkpoints,12)
    if(layout==='arena')assert(arena>0)
    return {seed,layout,flip,steps:ref.tick,checkpoints,views,arena,hash:hash.digest('hex')}
  }catch(e){
    console.error('First difference',json({seed,layout,flip,tick:ref.tick,actions,seats:room.seats.map(s=>[s.id,s.ctx,s.base?.rev,s.rev])}))
    throw e
  }
}
const rows=[]
for(const layout of ['together','apart','regions','arena'])for(const flip of [false,true]){
  if(process.argv[2]&&process.argv[2]!==layout)continue
  for(let seed=25;seed<=40;seed++){
    const row=await trace(seed,layout,flip)
    console.log('F7_REPLAY',json(row))
    rows.push(row)
  }
}
assert.equal(rows.length,process.argv[2]?32:128)
for(const k of ['steps','checkpoints','views','arena'])console.log('F7_TOTAL',k,rows.reduce((n,r)=>n+r[k],0))

// The original F05-F replay (e9bbc7b, run 51563710223) uses directions,
// never arena goals. Preserve every row including the checkpoint hash.
// Group by layout so parallel and serial invocations verify the same bytes.
const baseline={
  together:'11e69a327697e405007bdaeb8c6fe0b345ead917ece984ab5d45dfa39c8088b5',
  apart:'aa06e3ecd36985ef3715c28fe52b9edbba70e4af67c5691dd6809cf50f5f6753',
  regions:'194516f6c46efe7aa15ce03b4021970e4464f25481a912f8393463586a694110',
  arena:'1fa480d758eca5e94a7bf269b8ee78efeccfc8f09d5565157f37d6edde4aef76'
}
for(const layout of new Set(rows.map(r=>r.layout))){
  const group=rows.filter(r=>r.layout===layout)
  const digest=createHash('sha256').update(json(group)).digest('hex')
  assert.equal(digest,baseline[layout],'F05-F replay drift in '+layout)
  console.log('F1_PARITY',layout,group.length,digest)
}
