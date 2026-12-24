import test from 'node:test'
import assert from 'node:assert/strict'
import {Room} from '../../host/large/room.mjs'
import {frontier} from '../../host/large/world.mjs'
import {project} from '../../host/large/view.mjs'
import {assemble} from '../../host/large/wire.mjs'
import {split,partAt} from '../../host/large/stream.mjs'
import {client} from './client.mjs'
import {checkLocal} from './oracle.mjs'

test('F3 atomic cache validation, equal-tick recovery, delayed and evicted data',()=>{
  const w=frontier(21,128),room=new Room(w),h=w.heroes[3],c=client(room,1)
  Object.assign(h,{regionId:w.regions[1].id,x:32,y:45})
  const snap=c.poll(0)
  h.x=96
  const delta=c.send(1)
  assert.equal(delta.base,snap.rev)
  const poisoned=structuredClone(delta)
  poisoned.v.pages[0][1]='wrong'
  for(const bad of [poisoned,{...delta,r:50},{...delta,h:'changed'},{...delta,b:'other'}])assert.throws(()=>c.accept(bad))
  assert.equal(c.state,snap)
  assert.deepEqual(c.accept(delta).view,project(room,room.seats[1]))
  assert(!c.state.view.pages['0,0'])
  assert.equal(c.accept(delta).rev,2)
  const next=c.send(2)
  delete c.state.view.pages['3,1']
  assert.throws(()=>c.accept(next))
  const resync=c.poll(3,{rev:0})
  checkLocal(w,4,resync.view.entities)
  assert.equal(c.accept(next),resync)
  const lost=c.send(4)
  room.step(100)
  const recovery=c.send(101)
  assert.equal(recovery.base,null)
  assert.deepEqual(c.accept(recovery).view,project(room,room.seats[1]))
  assert.equal(c.accept(lost).tick,1)
})
test('F3 one bounded assembly, gap, timeout, replacement and checksum',()=>{
  const room=new Room(frontier(1,128)),c=client(room,0),s=room.seats[0],cache={}
  const packet=c.send(0)
  packet.padding='⚑'.repeat(62000)
  s.parts=split(packet,0)
  const parts=s.parts.parts.map((_,i)=>partAt(s,i)),receive=(i,t)=>assemble(cache,parts[i],c.binding,t)
  receive(0,0)
  assert.throws(()=>receive(2,1))
  assert.throws(()=>receive(1,5001))
  const full=parts.map((_,i)=>receive(i,i)).at(-1)
  assert.equal(c.accept(full).rev,1)
  parts[1].data='QUJD'+parts[1].data.slice(4)
  assert.throws(()=>parts.map((_,i)=>receive(i,i)))
  assert.throws(()=>split({...packet,padding:'x'.repeat(262144)},0))
})
