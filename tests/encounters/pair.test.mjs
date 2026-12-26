import {fixture} from './paired.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {decode,encode} from '../../src/persistence/codec.ts'
import {Room} from '../../host/large/room.mjs'
import {client} from '../large/client.mjs'
import {dist} from '../../src/regions.ts'

test('Two public clients, opposite views and one shared bridge target',async()=>{
  for(const kind of ['edges','bridge']){
    const w=await decode(await encode(fixture(kind))),r=w.regions[1]
    const room=new Room(w,undefined,true)
    const clients=room.seats.map((s,i)=>client(room,i))
    for(const [i,c] of clients.entries()){
      const v=c.poll(0).view
      assert.equal(!!v.entities[i?'h1':'h4'],kind==='bridge')
      assert(!JSON.stringify(v).includes('"ranges"'))
    }
    if(kind==='edges')continue
    const b=r.beasts.find(b=>dist(w.heroes[0],b)<=6)
    let due
    for(let n=1;n<=65;n++){
      for(const c of clients)c.poll(n*100,{input:{n,ctx:c.state.view.ctx,a:{attack:!due,dx:0,dy:0}}})
      assert(room.step(n*100))
      if(!due&&b.spawn){due=b.spawn;assert.equal(due,r.clock+34)}
      if(due===r.clock){assert(!b.spawn);break}
    }
    assert(due&&r.clock===due)
    assert.equal(w.heroes[0].kills+w.heroes[3].kills,1)
    const raw=await encode(w)
    assert.equal(await encode(await decode(raw)),raw)
    console.log('G2_PAIR',kind,due)
  }
})
