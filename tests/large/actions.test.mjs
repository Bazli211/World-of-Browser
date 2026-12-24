import {Room} from '../../host/large/room.mjs'
import {frontier} from '../../host/large/world.mjs'
import {reader} from '../../src/regions.ts'
import {pair,direct,compare} from './oracle.mjs'
import {client} from './client.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'

function two(room){
  return room.seats.map((_,i)=>{const c=client(room,i);c.poll(0);return c})
}
const order=(cmd,seq=1,rev=1,ctx=1)=>({cmd,seq,rev,ctx})
const move={n:1,ctx:1,a:{dx:1,dy:0,attack:false}}
test('F4 PRE-01 interrupt either seat and daily accounting, then compare 100 more ticks',()=>{
  for(const seed of [1,21,53])for(const which of [0,1])for(const boundary of [0,599]){
    const w=pair(seed),room=new Room(w)
    w.tick=boundary
    for(const i of [0,3])Object.assign(w.heroes[i],{level:2,points:1})
    const ctrl=structuredClone(w),clients=two(room)
    const r=w.regions[0],before=JSON.stringify(w)
    for(const c of clients)c.send(1,{order:order('guard'),input:move})
    let reads=0
    r[reader]=(x,y)=>++reads===1+which?undefined:r.terrain[y][x]
    assert.equal(room.step(2),false)
    assert.equal(JSON.stringify(w),before)
    for(const s of room.seats)assert(s.head&&s.ack===0&&s.events.length===0)
    delete r[reader]
    assert(room.step(3))
    compare(w,ctrl,room.lastEffects,direct(ctrl,move.a,move.a,[[1,'guard'],[4,'guard']]).all)
    for(const [i,c] of clients.entries()){
      const reply=c.poll(4,{order:order('guard'),input:{...move,n:2,a:{...move.a,dx:0}}})
      assert.equal(reply.outcome.status,'applied')
      assert.equal(reply.view.self.guard,1)
      assert.equal(reply.ack,1)
      assert.equal(room.seats[i].head,null)
    }
    for(let t=0;t<100;t++){
      assert(room.step(t+5))
      const {all}=direct(ctrl)
      compare(w,ctrl,room.lastEffects,all)
    }
  }
})
test('F4 PRE-02 Mira sees her Burst once, including after a lost response',()=>{
  for(const seed of [1,21,53])for(const split of [true,false]){
    const w=pair(seed,split),room=new Room(w)
    if(!split)for(let i=0;i<50;i++)direct(w)
    const ctrl=structuredClone(w),[a,b]=two(room)
    const m={order:order('burst')}
    b.send(1,m);b.send(2,m)
    assert(room.step(3))
    const {all}=direct(ctrl,{},{burst:true})
    compare(w,ctrl,room.lastEffects,all)
    const h=w.heroes[3],mine=e=>e.kind==='burst'&&e.x===h.x&&e.y===h.y
    assert.equal(h.burst,111)
    const lost=b.send(4,m)
    assert.equal(b.poll(5,m).effects.filter(mine).length,1)
    assert.equal(a.poll(5).effects.filter(mine).length,split?0:1)
    const next=b.poll(6)
    assert.equal(next.effects.length,0)
    assert.equal(b.accept(lost),next)
    assert.equal(next.ack,1)
  }
})
test('F4 sequence conflict, changed slots, stale target and expiring samples',()=>{
  const w=frontier(1,128),room=new Room(w),[a]=two(room),h=w.heroes[0]
  assert.throws(()=>a.send(1,{order:order('power',2)}),/gap/)
  assert.throws(()=>a.send(1,{input:{...move,a:{goal:{x:999,y:5}}}}),/outside/)
  assert.throws(()=>a.send(1,{input:{...move,a:{prey:0,life:99}}}),/outside/)
  a.send(1,{order:order('cast:0:wob.base:lance'),input:move})
  assert.throws(()=>a.send(2,{order:order('guard')}),/conflict/)
  h.build.slots[0]='wob.base:wave'
  const x=h.x
  room.step(601)
  assert.equal(h.x,x)
  assert.equal(a.poll(602).outcome.status,'rejected')
  assert.deepEqual(h.build.ready,{})
  a.send(603,{order:order('guard',2,a.state.rev)})
  room.step(604)
  assert.equal(a.poll(605).view.self.guard,1)
  a.send(606,{order:order('trial',3,a.state.rev)})
  room.step(607)
  const duel=a.poll(608)
  assert.equal(duel.view.ctx,2)
  assert(duel.view.area.arena)
  a.send(609,{input:move})
  assert.equal(room.seats[0].held,null)
})
test('F-T06 pending replay, takeover, expired history and permanent terrain outage',()=>{
  const w=frontier(21,128),room=new Room(w)
  let [c]=two(room)
  const first={order:order('guard'),input:move}
  c.send(1,first)
  const old=c
  c=client(room,0,2,c.control)
  assert.throws(()=>old.send(3,first))
  c.poll(4)
  c.send(5,{...first,input:{...move,ctx:c.state.view.ctx}})
  const r=w.regions[0],before=JSON.stringify(w)
  r[reader]=()=>undefined
  for(let i=0;i<4;i++)assert(!room.step(6+i))
  assert.equal(room.retries,3)
  assert.equal(JSON.stringify(w),before)
  assert(room.pause)
  delete r[reader]
  room.pause=''
  assert(room.step(11))
  const after=c.poll(12,first)
  assert.equal(after.view.self.guard,1)
  for(let i=2;i<=35;i++){
    const o=order('buy',i,c.state.rev,c.state.view.ctx)
    c.send(i+20,{order:o})
    assert(room.step(i+20))
    assert.equal(c.poll(i+20).ack,i)
  }
  const replay=c.poll(100,first)
  assert.equal(replay.outcome.status,'resync')
  assert.equal(room.seats[0].history.length,32)
  assert.equal(replay.view.self.guard,1)
})
