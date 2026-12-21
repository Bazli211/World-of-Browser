// Run the hosted build with a live ephemeral room and disposable invitations.
import {room} from '../host/server.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const game=room(),s=game.server
s.listen(0,'127.0.0.1')
await once(s,'listening')
const timer=setInterval(game.step,100)
async function visit(seat){
  const dir=mkdtempSync(join(tmpdir(),'wob-host-'))
  try{
    const url='http://127.0.0.1:'+s.address().port+'/#'+seat.token
    const child=spawn(process.env.CHROME_BIN||'google-chrome',[
      '--headless','--disable-gpu','--disable-background-networking','--no-first-run',
      '--user-data-dir='+dir,'--virtual-time-budget=1000','--dump-dom',url
    ],{timeout:25000,stdio:['ignore','pipe','ignore']})
    let html=''
    child.stdout.on('data',data=>html+=data)
    const [code]=await once(child,'close')
    assert.equal(code,0)
    const name=seat.id===1?'Rowan':'Mira'
    assert.ok(html.includes('id="saved">Hosted · '+name+'</span>'),'Missing hosted seat '+name)
    assert.ok(html.includes('id="legacy" hidden'),'Hosted mode must disable switching')
    console.log('PASS · Chrome hosted seat '+name)
  }finally{rmSync(dir,{recursive:true,force:true,maxRetries:3})}
}
try{
  const results=await Promise.allSettled(game.seats.map(visit))
  for(const item of results)if(item.status==='rejected')throw item.reason
}finally{clearInterval(timer);s.close()}
