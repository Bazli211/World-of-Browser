import {legacy as asOld,historical} from '../forge/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {modules} from './stops.mjs'
import {sample} from './transitions.mjs'
import {Room} from '../../host/large/room.mjs'
import {client} from '../large/client.mjs'

const e=await modules()
for(const source of ['east-11','paused-65']){
  test('Resume the original '+source+' snapshot on both halves of a mixed walk',async()=>{
    const raw=sample(source),a=await e.decode(raw),h=e.player(a),r=a.regions[1],gate=a.regions[0].id
    assert.equal(historical(await e.encode(a)),raw)
    const goal=e.ground(r).sites.find(p=>p.name==='Sun Spire')
    const watch=e.trailWatch()
    let b,arrival=0,reloads=0
    while(a.tick<3000&&h.regionId===r.id){
      if([11,61,65,300].includes(a.tick)||arrival&&[33,100].includes(a.tick-arrival)){
        const current=await e.encode(a)
        if(b)assert.equal(await e.encode(b),current)
        b=await e.decode(current)
        assert.notEqual(a,b)
        reloads++
      }
      const attack=Math.floor((a.tick-11)/10)%2===0
      const cmd=arrival?{travel:gate,attack}:{goal,attack}
      if(a.tick%47===0)e.ground(b.regions[1]).router.evict()
      assert.deepEqual(e.tick(b,cmd),e.tick(a,cmd))
      assert.deepEqual([e.player(b).regionId,e.player(b).x,e.player(b).y],[h.regionId,h.x,h.y])
      if(h.regionId!==r.id)break
      e.signpost(r,h)
      e.signpost(b.regions[1],e.player(b))
      if(!arrival&&!e.dist(h,goal)){arrival=a.tick;watch.reset()}
      else assert.equal(watch.observe(a,cmd.goal,cmd.travel),undefined)
    }
    assert.equal(reloads,source==='east-11'?6:4)
    assert.equal(h.regionId,gate)
    assert.equal(h.falls,0)
    assert.equal(await e.encode(b),await e.encode(a))
    console.log('G22_RELOAD',source,arrival,a.tick,reloads)
  })
}

test('Both hosted seats replace waypoints with movement samples and resume on a fresh goal',()=>{
  const d=e.prepareFrontier(301,256,'Rowan',0,0,true)
  while(!d.stage.slice()){}
  const w=d.finish(),room=new Room(w,undefined,true),r=w.regions[1]
  const players=room.seats.map(s=>w.heroes[s.id-1])
  const clients=room.seats.map((s,i)=>client(room,i))
  for(const c of clients)c.poll(0)
  let n=0
  let walk=1
  const send=(c,a)=>c.poll(n*100,{input:{n,ctx:c.state.view.ctx,a,...(a.goal?{walk}:{})}})
  function move(action){
    n++
    clients.forEach((c,i)=>send(c,action(i)))
    assert(room.step(n*100))
  }
  while(n<50&&players.some(h=>h.regionId!==r.id)){
    move(i=>players[i].regionId===r.id?{dx:0,dy:0,attack:false}:{travel:r.id})
  }
  for(const h of players)assert.deepEqual([h.regionId,h.x,h.y],[r.id,14,8])
  for(const c of clients)c.poll(n*100)
  const goal={x:24,y:8}
  n++
  for(const c of clients){
    assert.throws(()=>send(c,{goal,attack:true}),/Malformed request/)
    assert.throws(()=>send(c,{goal:{x:204,y:189}}),/outside current view/)
  }
  for(let i=0;i<6;i++)move(()=>({goal}))
  const stopped=players.map(h=>h.x)
  assert(stopped.every(x=>x>14&&x<24))
  for(let i=0;i<20;i++)move(seat=>({dx:0,dy:0,attack:(i+seat)%2===0}))
  assert.deepEqual(players.map(h=>h.x),stopped)
  walk++
  for(let i=0;i<24;i++)move(()=>({goal}))
  for(const h of players)assert.equal(e.dist(h,goal),0)
  for(let i=0;i<30&&players.some(h=>h.regionId===r.id);i++)
    move(j=>players[j].regionId===r.id?{travel:w.regions[0].id}:{dx:0,dy:0,attack:false})
  for(const h of players)assert.equal(h.regionId,w.regions[0].id)
})
