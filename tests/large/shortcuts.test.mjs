import test from 'node:test'
import assert from 'node:assert/strict'
import {command} from '../../src/engine.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import {Room} from '../../host/large/room.mjs'
import {frontier} from '../../host/large/world.mjs'
import {page} from './input-page.mjs'

for(const i of [0,1])for(const slot of [0,1,2]){
  test('F.1 B · restored empty slot '+slot+' keeps seat '+i+' connected',async()=>{
    const w=frontier(21,128),hero=w.heroes[i?3:0]
    assert(command(w,hero,'slot:'+slot+':'))
    const room=new Room(await decode(await encode(w))),seat=room.seats[i],ui=page(room,i)
    await ui.start()
    assert(ui.el('s'+slot).disabled)
    const before=JSON.stringify(room.w)
    ui.key('ArrowRight')
    ui.key(String(slot+1))
    assert.equal(ui.read('queue.length'),0,'disabled shortcut queued a command')
    for(let n=0;n<3;n++){
      const m=await ui.poll()
      assert.equal(m.order,null)
      assert.equal(m.input.a.dx,1)
      assert.equal(ui.el('status').textContent,'Connected')
      assert.equal(seat.ack,0)
      assert.equal(seat.head,null)
    }
    assert.equal(JSON.stringify(room.w),before)
    ui.env.window.onblur()
    ui.key('b')
    const {order}=await ui.poll()
    assert.equal(order.seq,1)
    assert.equal(order.cmd,'burst')
    assert(room.step(100))
    await ui.poll()
    assert.equal(seat.history.length,1)
    assert.equal(seat.history[0].result.status,'applied')
    assert.equal(ui.read("state.effects.filter(e=>e.kind==='burst').length"),1)
    await ui.poll()
    assert.equal(ui.read('state.effects.length'),0)
  })
}
