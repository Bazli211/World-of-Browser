// Generate the public specimen deterministically. No live invitations or headers.
import {encode,decode} from '../../src/persistence/codec.ts'
import {Room,protocol,manifest} from '../../host/large/room.mjs'
import {frontier} from '../../host/large/world.mjs'
import {apply} from '../../host/large/wire.mjs'
import assert from 'node:assert/strict'
export async function specimen(){
  const lines=[]
  const w=frontier(21,128),checkpoint=await encode(w)
  let room,s,auth,state
  function open(world,epoch){
    room=new Room(world,'example-world')
    room.epoch=epoch
    room.durable=world.tick
    s=room.seats[1]
    state=null
  }
  function join(){
    const request={protocol,manifest,join:''}
    const response=room.exchange(s,request,0)
    s.control=response.control='example-'+room.epoch
    const {binding,control}=response
    auth={protocol,manifest,binding,control}
    lines.push({label:'join',request,response})
  }
  function exchange(label,order=null,drop=false){
    const request={...auth,rev:state?.rev??0,cursor:state?.cursor??0,part:'',index:0,input:null,order}
    const response=JSON.parse(JSON.stringify(room.exchange(s,request,room.w.tick)))
    lines.push({label,request,response})
    if(!drop)state=apply(state,response,auth.binding)
  }
  open(w,'session-one')
  join()
  exchange('initial keyframe')
  const order={seq:1,ctx:1,rev:1,cmd:'burst'}
  exchange('queued',order)
  room.step(1)
  exchange('lost delta',order,true)
  exchange('same sequence retry',order)
  assert.equal(state.outcome.status,'applied')
  const again={...order,seq:2,rev:state.rev}
  exchange('second request',again)
  room.step(2)
  exchange('cooldown rejection',again)
  assert.equal(state.outcome.status,'rejected')
  open(await decode(checkpoint),'session-two')
  room.notice='Restart · restored 0'
  const request=lines.at(-1).request
  assert.throws(()=>room.exchange(s,request,3),/Controller replaced/)
  lines.push({label:'old controller with new invitation',request,status:403})
  join()
  exchange('replacement after restart')
  return lines
}
