// Small launcher for a fresh or returning Runescript outing.
// Keep hosting, room recovery, LAN adapter checks and invitations in the usual server.
import {main} from '../host/large/server.mjs'
import {sharedGame} from '../host/large/standard.mjs'
process.env.WOB_HOST='127.0.0.1'
main(()=>sharedGame(21,256,'encounters',true),'.wob-runes',true,true).catch(error=>{
  console.error(error.message)
  process.exitCode=1
})
