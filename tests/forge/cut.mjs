import {openVault} from '../../host/large/vault.mjs'
import {client} from '../large/client.mjs'
import assert from 'node:assert/strict'
const [dir,stage]=process.argv.slice(2)
const v=await openVault(dir,{standard:true,hook:name=>{
  if(name===stage)process.kill(process.pid,'SIGKILL')
}})
const c=client(v.room,1)
const {view,rev}=c.poll(0)
c.send(1,{order:{seq:1,ctx:view.ctx,rev,cmd:'forge:0'}})
assert(v.room.step(2))
assert.equal(c.poll(3).view.self.workshop.rank,1)
assert.equal(v.room.durable,0)
await v.save()
throw Error('Interruption missed')
