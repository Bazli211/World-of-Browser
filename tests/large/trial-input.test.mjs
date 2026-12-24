import assert from 'node:assert/strict'
import test from 'node:test'
import {Room} from '../../host/large/room.mjs'
import {decode} from '../../src/persistence/codec.ts'
import {client} from './client.mjs'
import {direct,compare} from './oracle.mjs'
import {approach,point,goal,right} from './trial-route.mjs'

for(const seat of [0,1])for(const axis of ['x','y']){
  test('F.1 A · trial goals and directions agree across Basin '+axis+'=64 for seat '+seat,async()=>{
    const saves=await approach(seat,axis)
    for(const n of [63,64,68])for(const a of [right,goal]){
      const w=await decode(saves[n]),ref=await decode(saves[n])
      const room=new Room(w),id=room.seats[seat].id,c=client(room,seat)
      const origin=point(w.heroes[id-1])
      const {rev,view}=c.poll(0)
      c.send(1,{order:{seq:1,ctx:view.ctx,rev,cmd:'trial'}})
      assert(room.step(2))
      compare(w,ref,room.lastEffects,direct(ref,{},{},[[id,'trial']]).all)
      const trial=c.poll(3).view
      assert(trial.area.arena)
      assert.deepEqual(point(trial.entities['h'+id]),[2,4])
      c.send(4,{input:{n:1,ctx:trial.ctx,a}})
      assert.deepEqual(room.seats[seat].held.a,a)
      for(let t=100;t<=400;t+=100){
        assert(room.step(t))
        // Feed the intended action to the independent engine, never the host's filtered input.
        const {all}=direct(ref,seat?{}:a,seat?a:{})
        const actual=c.poll(t).view.entities['h'+id]
        const expected=ref.duels.flatMap(d=>d.fighters).find(f=>f.id===id)
        assert.deepEqual(point(actual),point(expected),JSON.stringify({id,origin,a,t}))
        assert.deepEqual(point(w.heroes[id-1]),origin)
        compare(w,ref,room.lastEffects,all)
      }
      assert.deepEqual(point(c.state.view.entities['h'+id]),[4,4])
    }
  })
}
