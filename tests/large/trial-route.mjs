import assert from 'node:assert/strict'
import {Room} from '../../host/large/room.mjs'
import {frontier} from '../../host/large/world.mjs'
import {encode} from '../../src/persistence/codec.ts'
import {client} from './client.mjs'

// Ordinary gate travel and cardinal movement. Reuse the exact pre-trial saves
// for the keyboard, mouse and touch branches of the browser comparison.
export async function approach(seat,axis){
  const w=frontier(21),room=new Room(w),c=client(room,seat)
  const hero=w.heroes[room.seats[seat].id-1],basin=w.regions[1].id
  c.poll(0)
  function walk(whileMoving,a){
    while(whileMoving()){
      const n=w.tick+1
      assert(n<=240,'Basin approach stalled')
      c.send(n*100,{input:{n,ctx:c.state.view.ctx,a}})
      assert(room.step(n*100))
      c.poll(n*100)
    }
  }
  const east={dx:1,dy:0,attack:false},south={dx:0,dy:1,attack:false}
  walk(()=>hero.regionId!==basin,{travel:basin})
  if(axis==='y'){
    walk(()=>hero.x<17,east)
    walk(()=>hero.y<53,south)
    walk(()=>hero.x>16,{...east,dx:-1})
  }
  const saves={}
  for(const n of [63,64,68]){
    walk(()=>hero[axis]<n,axis==='x'?east:south)
    assert.deepEqual(point(hero),axis==='x'?[n,8]:[16,n])
    assert(c.state.view.self.trial)
    saves[n]=await encode(w)
  }
  return saves
}
export const point=h=>[h.x,h.y]
export const goal={goal:{x:6,y:4}}
export const right={dx:1,dy:0,attack:false}
