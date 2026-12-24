import {openVault} from '../../host/large/vault.mjs'
const v=await openVault(process.argv[2],{hook:stage=>{
  if(stage===process.argv[3])process.kill(process.pid,'SIGKILL')
}})
v.room.seats[0].last=1
v.room.step(1)
await v.save()
throw Error('Crash hook missed')
