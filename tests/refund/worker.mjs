// Separate process, real vault, HTTP server and controller requests.
// Only timing and publication interruption are controlled through IPC.
import {openVault} from '../../host/large/vault.mjs'
import {serve} from '../../host/large/server.mjs'
import {runeManifest} from '../../host/large/room.mjs'
import {encode} from '../../src/persistence/codec.ts'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const [folder,point]=process.argv.slice(2)
const v=await openVault(folder,{strict:true,standard:true,hook:event=>{
  if(event===point)process.kill(process.pid,'SIGKILL')
}})
const {room}=v,server=serve(room)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const snap=async()=>({body:await encode(room.w),durable:room.durable,
  receipts:room.seats.map(({id,ack,history})=>({id,ack,history}))})
process.on('message',async({cmd,n})=>{
  if(cmd==='stop'){
    server.close()
    await v.close(false)
    process.disconnect()
    return
  }
  if(cmd==='step'){
    while(room.w.tick<n)assert(v.step())
  }else if(cmd==='save')assert(await v.save())
  else if(cmd==='export')await v.exportTo(n)
  else if(cmd==='scheduled'){
    assert.equal(room.w.tick,50)
    for(let i=0;i<500&&room.durable!==50;i++)await new Promise(r=>setTimeout(r,10))
    assert.equal(room.durable,50)
  }else assert.equal(cmd,'snap')
  process.send(await snap())
})
process.send({origin:'http://127.0.0.1:'+server.address().port,
  protocol:room.protocol,manifest:runeManifest,keys:room.seats.map(s=>s.token),...await snap()})
