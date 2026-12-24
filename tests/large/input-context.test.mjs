import test from 'node:test'
import assert from 'node:assert/strict'
import {frontier} from '../../host/large/world.mjs'
import {Room} from '../../host/large/room.mjs'
import {command} from '../../src/engine.ts'
import {ring,duelFor} from '../../src/arena.ts'
import {endReign} from '../../src/history.ts'
import {arrive} from '../../src/exploration.ts'
import {ground,reader} from '../../src/regions.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import {client} from './client.mjs'
import {page} from './input-page.mjs'
import {compare,direct} from './oracle.mjs'
import {point,goal,right} from './trial-route.mjs'

const order=(c,cmd)=>({seq:c.state.ack+1,rev:c.state.rev,ctx:c.state.view.ctx,cmd})
const input=(c,n,a)=>({ctx:c.state.view.ctx,n,a})
const fighter=(w,h)=>duelFor(w,h).fighters.find(f=>f.id===h.id)
function connect(room,i=0,previous){
  const c=client(room,i,0,previous?.control)
  c.poll(0)
  return c
}
// Controlled role fixture. Both coordinates exceed the page boundary.
// The original incident's natural walks are in trial-route.mjs.
async function remote(i,defend=false){
  const w=frontier(21,128),h=w.heroes[i?3:0],r=w.regions[1]
  const {x,y}=ground(r).sites.find(p=>p.x>=64&&p.y>=64)
  Object.assign(h,{x,y,regionId:r.id})
  arrive(w,h)
  if(defend){
    const rival=w.heroes[i?4:2]
    if(!i){
      endReign(w,rival)
      w.crowns[h.faction]=0
    }
    assert(command(w,h,'trial'))
    assert.equal(w.crowns[h.faction],h.id)
    rival.trial=0
    assert(command(w,rival,'trial'))
  }else{
    if(i)assert(command(w,w.heroes[4],'trial'))
    assert(command(w,h,'trial'))
  }
  return decode(await encode(w))
}
test('F.1 C01–02 · both axes beyond 64, both identities and either fighter order',async()=>{
  for(const i of [0,1])for(const defend of [false,true]){
    const w=await remote(i,defend),ref=await decode(await encode(w)),room=new Room(w),c=connect(room,i)
    const h=w.heroes[room.seats[i].id-1],origin=point(h)
    assert(origin.every(n=>n>=64))
    const a=defend?{goal:{x:8,y:4}}:goal
    assert.deepEqual(point(fighter(w,h)),[defend?12:2,4])
    c.send(1,{input:input(c,1,a)})
    for(let t=100;t<=400;t+=100){
      assert(room.step(t))
      compare(w,ref,room.lastEffects,direct(ref,i?{}:a,i?a:{}).all)
      assert.deepEqual(point(h),origin)
    }
    assert.deepEqual(point(c.poll(401).view.entities['h'+h.id]),[defend?10:4,4])
  }
})
test('F.1 C03 · exclude letterbox and invalid goals without altering the current input',async()=>{
  const room=new Room(await remote(0)),c=connect(room),s=room.seats[0]
  const before=JSON.stringify(room.w)
  for(const [x,y] of [[-1,0],[0,-1],[1.1,0],[0,3.5],[15,1],[1,9]]){
    assert.throws(()=>c.send(1,{input:input(c,1,{goal:{x,y}})}),{status:400})
    assert.equal(s.sample,0)
    assert.equal(s.held,null)
  }
  assert.equal(JSON.stringify(room.w),before)
  // Use the actual camera and served canvas handler on a fresh trial.
  const other=new Room(await remote(1)),browser=page(other,1)
  await browser.start()
  const aim=(x,y)=>browser.el('canvas').onpointerdown({clientX:x,clientY:y})
  aim(10,10)
  assert.equal((await browser.poll()).input.a.goal,undefined)
  for(const [x,y] of [[0,0],[14,8]]){
    aim((10+x)*20+10,(6+y)*20+10)
    assert.deepEqual((await browser.poll()).input.a,{goal:{x,y}})
    assert.deepEqual(other.seats[1].held.a,{goal:{x,y}})
  }
})
test('F.1 C04 · entering, leaving and repeating the same crown trial clears movement',()=>{
  const w=frontier(21,128),h=w.heroes[0],room=new Room(w),c=connect(room)
  const origin=point(h),s=room.seats[0]
  c.send(1,{order:order(c,'trial'),input:input(c,1,{goal:{x:28,y:10}})})
  assert(room.step(2))
  assert.deepEqual(point(fighter(w,h)),[2,4])
  assert.equal(s.held,null)
  c.poll(3)
  const delayed=input(c,5,goal)
  c.send(3,{input:input(c,2,goal)})
  // Finish on the next tick and bring forward the next opportunity for this synthetic control.
  duelFor(w,h).age=ring.duration-1
  fighter(w,h).hp=1
  assert(room.step(4))
  assert(!duelFor(w,h))
  assert.equal(s.held,null)
  c.poll(5)
  c.send(5,{input:delayed})
  assert(room.step(6))
  assert.deepEqual(point(h),origin)
  assert.equal(s.held,null)
  h.trial=0
  c.poll(7)
  c.send(7,{order:order(c,'trial')})
  assert(room.step(8))
  c.poll(9)
  assert.notEqual(c.state.view.ctx,delayed.ctx)
  c.send(9,{input:delayed})
  assert(room.step(10))
  assert.deepEqual(point(fighter(w,h)),[2,4])
  assert.equal(w.tick,5)
})
test('F.1 C05 · rejoin in reverse after trial restore, retry once, fence old controller',async()=>{
  const w=await remote(0),h=w.heroes[0],room=new Room(w),a=connect(room),b=connect(room,1)
  const head=order(a,'burst')
  a.send(1,{input:input(a,1,right),order:head})
  const other=connect(room,1,b),fresh=connect(room,0,a)
  assert(other.state.view.self.id===4&&fresh.state.view.area.arena)
  assert.throws(()=>a.send(2,{input:input(a,2,right)}),{status:403})
  fresh.send(3,{order:head})
  assert(room.step(4))
  assert.deepEqual(point(fighter(w,h)),[2,4])
  // Burst is out of range. The same terminal outcome must survive lost replies.
  assert.equal(fresh.poll(5,{order:head}).outcome.status,'rejected')
  assert.equal(room.seats[0].history.length,1)
  fresh.send(6,{input:input(fresh,1,goal)})
  for(let t=100;t<=400;t+=100)assert(room.step(t))
  assert.deepEqual(point(fresh.poll(401).view.entities.h1),[4,4])
})
test('F.1 C06 · a newer arena goal expires at exactly 600 ms despite an old replay',async()=>{
  for(const elapsed of [599,600]){
    const w=await remote(0),room=new Room(w),c=connect(room)
    c.send(10,{input:input(c,2,goal)})
    c.send(500,{input:input(c,1,{dx:-1,dy:0,attack:false})})
    assert(room.step(10+elapsed))
    assert.deepEqual(point(fighter(w,w.heroes[0])),[elapsed===599?3:2,4])
    assert.equal(room.seats[0].sample,2)
  }
})
test('F.1 C10 · abort and retry a trial alongside a distant moving guest casting Burst',async()=>{
  const w=frontier(21,128),r=w.regions[1],room=new Room(w),a=connect(room),b=connect(room,1)
  for(let n=1;n<=12;n++){
    if(w.heroes[3].regionId!==r.id)b.send(n*100,{input:input(b,n,{travel:r.id})})
    assert(room.step(n*100))
    b.poll(n*100)
  }
  assert.equal(w.heroes[3].regionId,r.id)
  a.poll(1200)
  const before=await encode(w),ref=await decode(before),x=w.heroes[3].x
  a.send(1201,{order:order(a,'trial')})
  b.send(1201,{input:input(b,13,right),order:order(b,'burst')})
  const heads=room.seats.map(s=>s.head),read=r[reader]
  r[reader]=Object.assign(()=>undefined,{ground:ground(r)})
  try{assert.equal(room.step(1300),false)}finally{r[reader]=read}
  assert.equal(await encode(w),before)
  for(const [i,s] of room.seats.entries()){
    assert.equal(s.ack,0)
    assert.equal(s.head,heads[i])
  }
  assert(room.step(1301))
  compare(w,ref,room.lastEffects,direct(ref,{},{...right,burst:true},[[1,'trial']]).all)
  assert(w.heroes[3].x>x)
  const rowan=a.poll(1302),mira=b.poll(1302)
  assert(rowan.view.area.arena)
  assert(!rowan.effects.length)
  assert.equal(mira.effects.filter(e=>e.kind==='burst').length,1)
  assert.deepEqual(room.seats.map(s=>s.history.map(o=>o.result.status)),[['applied'],['applied']])
})
