import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {serve} from '../../host/large/server.mjs'
import {Room,protocol,manifest} from '../../host/large/room.mjs'
import {frontier} from '../../host/large/world.mjs'
import {encode,decode} from '../../src/persistence/codec.ts'
import {pair} from './oracle.mjs'
const join={protocol,manifest,join:''}
test('F1 isolated seats, takeover fence, neutral reservation and no time debt',async()=>{
  const room=new Room(await decode(await encode(frontier(21,128))))
  const [a,b]=room.seats
  assert.equal(room.step(0),false)
  const j=room.exchange(a,join,1),k=room.exchange(b,join,1)
  assert.deepEqual([j.id,k.id],[1,4])
  const conflict=room.exchange(a,join,2)
  assert(conflict.conflict)
  assert.equal(room.exchange(a,{...join,join:conflict.offer},3).id,1)
  const old={protocol,manifest,binding:j.binding,control:j.control}
  for(const seat of [a,b])assert.throws(()=>room.exchange(seat,old,4),/replaced/)
  assert(room.step(4))
  assert(!room.step(2503))
  room.exchange(b,join,100000)
  assert(room.step(100001))
  assert.equal(room.w.tick,2)
})
test('F1 reject before admission, including real loopback codecs',async t=>{
  const room=new Room(pair()),server=serve(room)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const origin='http://127.0.0.1:'+server.address().port
  const post=(data=join,headers={})=>fetch(origin+'/sync',{method:'POST',body:JSON.stringify(data),
    headers:{origin,'content-type':'application/json',authorization:'Bearer '+room.seats[0].token,...headers}})
  for(const [m,h,status] of [[join,{origin:'null'},403],[join,{authorization:'Bearer old'},403],
    [join,{'accept-encoding':'identity;q=0,gzip;q=0'},406],[join,{'content-encoding':'br'},415],
    [{...join,manifest:'stale'},{},409],[{...join,id:4},{},400],['x'.repeat(1025),{},413]]){
    assert.equal((await post(m,h)).status,status)
  }
  assert(!room.step())
  const res=await post()
  assert.equal(res.headers.get('content-encoding'),'gzip')
  const j=await res.json()
  assert.equal(j.id,1)
  assert.equal((await post({...join,join:j.control},{'accept-encoding':'identity'})).headers.get('content-encoding'),null)
})
