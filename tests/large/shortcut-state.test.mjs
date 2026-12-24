import test from 'node:test'
import assert from 'node:assert/strict'
import {Room} from '../../host/large/room.mjs'
import {frontier} from '../../host/large/world.mjs'
import {command} from '../../src/engine.ts'
import {page} from './input-page.mjs'
import {client} from './client.mjs'

test('F.1 C07 · all six active shortcuts agree with buttons through exact readiness',async()=>{
  for(const seat of [0,1])for(const i of [0,1,2])for(const button of [false,true]){
    const w=frontier(21,128),room=new Room(w),s=room.seats[seat],ui=page(room,seat)
    const h=w.heroes[s.id-1],id=h.build.slots[i]
    // Synthetic cooldown with one tick remaining.
    h.build.ready[id]=1
    await ui.start()
    const tap=()=>button?ui.el('s'+i).onclick():ui.key(String(i+1))
    assert(ui.el('s'+i).disabled)
    tap()
    for(let p=0;p<3;p++)assert.equal((await ui.poll()).order,null)
    assert.equal(s.ack,0)
    assert(room.step(100))
    await ui.poll()
    assert.equal(ui.read('state.tick'),1)
    assert(!ui.el('s'+i).disabled)
    tap()
    const {order}=await ui.poll()
    assert.equal(order.cmd,'cast:'+i+':'+id)
    assert.equal(order.seq,1)
    assert.equal(s.head.cmd,order.cmd)
    assert(room.step(200))
    await ui.poll()
    assert.equal(s.history.length,1)
    assert.equal(s.ack,1)
  }
})

test('F.1 C08 · empty key cannot change an outstanding head or replay a lost result',async()=>{
  const w=frontier(21,128),room=new Room(w),s=room.seats[0],ui=page(room,0)
  assert(command(w,w.heroes[0],'slot:2:'))
  await ui.start()
  ui.key('1')
  const head=(await ui.poll()).order
  ui.key('3')
  assert.equal(ui.read('queue.length'),0)
  assert.deepEqual((await ui.poll()).order,head)
  assert(room.step(100))
  assert.equal(s.events.filter(e=>e.kind==='burst').length,1)
  const until=w.heroes[0].build.ready[head.cmd.slice(7)]
  assert(until>1)
  ui.drop()
  assert.deepEqual((await ui.poll()).order,head)
  assert.match(ui.el('status').textContent,/Reconnecting/)
  ui.key('1')
  assert.equal((await ui.poll()).order,null)
  assert.equal(ui.read('state.ack'),1)
  assert.equal(s.history.length,1)
  assert.equal(w.heroes[0].build.ready[head.cmd.slice(7)],until)
  ui.key('2')
  const pending=(await ui.poll()).order
  assert.equal(pending.seq,2)
  assert.equal(pending.cmd,'cast:1:wob.base:wave')
  assert(command(w,w.heroes[0],'slot:1:wob.base:storm'))
  assert(room.step(200))
  assert.deepEqual((await ui.poll()).order,pending)
  assert.equal(ui.read('state.outcome.status'),'rejected')
  assert.equal(s.history.length,2)
  assert.equal(w.heroes[0].build.ready['wob.base:storm'],undefined)
  assert.equal(w.heroes[0].build.ready['wob.base:wave'],undefined)
})

test('F.1 C09 · lifecycle, passive slot, modified keys, blur and refreshed loadout',async()=>{
  const w=frontier(21,128),room=new Room(w),ui=page(room,0)
  const start=ui.start()
  ui.key('1')
  await start
  for(const props of [{repeat:true},{altKey:true},{metaKey:true},{ctrlKey:true}])ui.key('1',props)
  ui.key('4')
  ui.read('castSlot(3);castSlot(-1);castSlot(0.5)')
  ui.key('ArrowRight')
  ui.env.window.onblur()
  assert.equal((await ui.poll()).input.a.dx,0)
  assert.equal(ui.read('queue.length'),0)
  assert.equal(room.seats[0].head,null)
  room.pause='Save paused'
  await ui.poll()
  assert(ui.el('controls').disabled)
  ui.key('1')
  assert.equal((await ui.poll()).order,null)
  room.pause=''
  assert(command(w,w.heroes[0],'slot:0:'))
  await ui.poll()
  assert(ui.el('s0').disabled)
  ui.key('1')
  assert.equal((await ui.poll()).order,null)
  assert.equal(ui.el('status').textContent,'Connected')
  ui.key('b')
  assert.equal((await ui.poll()).order.seq,1)
})

test('F.1 C09 · intentionally incomplete casts still fail admission without mutation',()=>{
  const room=new Room(frontier(21,128)),c=client(room,0),s=room.seats[0]
  const {rev,view}=c.poll(0)
  const before=JSON.stringify(room.w)
  for(const cmd of ['cast:0:','cast:3:wob.base:edge','cast:-1:wob.base:lance']){
    assert.throws(()=>c.send(1,{order:{cmd,seq:1,rev,ctx:view.ctx}}),{status:400})
  }
  assert.equal(s.ack,0)
  assert.equal(s.head,null)
  assert.equal(JSON.stringify(room.w),before)
})
