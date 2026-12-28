// Run the hosted build with a live ephemeral room and disposable invitations.
import {room} from '../host/server.mjs'
import {lanInterfaces} from '../host/lan.mjs'
import {createWorld,install,switchHero} from '../src/engine.ts'
import {bundled} from '../src/regions.ts'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
let lanTest
if(process.argv.includes('--lan-test')){
  try{lanTest=lanInterfaces()[0]}catch(err){
    if(err.code!=='ERR_SYSTEM_ERROR')throw err
  }
  if(!lanTest){
    console.log('SKIP · LAN Chrome test: no accessible private IPv4 interface')
    process.exit(0)
  }
}
// A fixed seed makes the two commissions and guest route reproducible.
// Keep the real server, private invitations and profile handoff.
const dir=mkdtempSync(join(tmpdir(),'wob-seats-')),file=join(dir,'room.json')
const world=createWorld(7,'Rowan',0,0)
install(world,bundled)
switchHero(world,{name:'Mira',race:1,affinity:1},'auto')
switchHero(world,{id:1},'auto')
writeFileSync(file,JSON.stringify(world))
const game=room({lanTest,file}),s=game.server
// Prime the authoritative room with both seats idle. Each reconnect receives both captains.
for(let i=0;i<1800;i++){game.seats[0].last=Date.now();game.step()}
const address=lanTest?.address??'127.0.0.1'
s.listen(0,address)
await once(s,'listening')
const origin='http://'+address+':'+s.address().port
if(lanTest)console.log('Testing Chrome on an explicit private IPv4 LAN-test origin')
const timer=setInterval(game.step,100)
let handoff=false
// For the fresh profile only, exercise the same journal button a player would
// use after reconnecting. No access to the old profile or its session storage.
s.prependListener('request',(req,res)=>{
  if(!handoff)return
  if(req.method==='POST'){
    res.on('finish',()=>game.step())
    return
  }
  if(req.url!=='/')return
  const end=res.end.bind(res)
  res.end=page=>end(page.replace('</body>',`<script>
    const observe=new MutationObserver(()=>{
      if(document.querySelector('#place').textContent!=='Ember Reach')return
      observe.disconnect()
      document.querySelector('[data-act="journal"]').click()
      document.querySelector('[data-act="do-contract"]').click()
    })
    observe.observe(document.getElementById('place'),{childList:true})
  </script></body>`))
})
async function visit(seat){
  const dir=mkdtempSync(join(tmpdir(),'wob-host-'))
  try{
    // Two fresh Windows profiles can take over 25 s to start on the LAN runner.
    // Only the process watchdog changes. The virtual clock and game checks stay fixed.
    const timeout=process.platform==='win32'?60000:25000
    const start=Date.now(),name=seat.id===1?'Rowan':'Mira'
    const url=origin+'/#'+seat.token
    const child=spawn(process.env.CHROME_BIN||'google-chrome',[
      '--headless','--disable-gpu','--disable-background-networking','--no-first-run',
      handoff?'--window-size=390,844':'--window-size=1366,768','--user-data-dir='+dir,'--virtual-time-budget=1000','--dump-dom',url
    ],{timeout,stdio:['ignore','pipe','ignore']})
    let html=''
    child.stdout.on('data',data=>html+=data)
    const [code,signal]=await once(child,'close')
    const elapsed=Date.now()-start
    console.log('Hosted Chrome',name,elapsed+' ms, DOM bytes',Buffer.byteLength(html))
    assert.equal(code,0,name+' Chrome exit '+code+' signal '+signal+' after '+elapsed+' ms (limit '+timeout+' ms)')
    assert.ok(html.includes('id="saved">Hosted · '+name+'</span>'),'Missing hosted seat '+name)
    assert.ok(html.includes('id="legacy" hidden'),'Hosted mode must disable switching')
    if(handoff){
      assert.match(html.match(/id="place"[^>]*>([^<]+)/)?.[1]||'',/^Ember Reach$/)
      assert.equal(seat.ack,2,'New profile should continue at sequence 2')
    }
    console.log('PASS · '+(lanTest?'LAN-test ':'')+'Chrome hosted seat '+name+(handoff?' · fresh profile reconnect and next command':''))
  }finally{rmSync(dir,{recursive:true,force:true,maxRetries:3})}
}
try{
  const results=await Promise.allSettled(game.seats.map(visit))
  for(const item of results)if(item.status==='rejected')throw item.reason
  clearInterval(timer)
  const seat=game.seats[1]
  async function send(action={},extra={}){
    const res=await fetch(origin+'/sync',{method:'POST',headers:{origin,authorization:'Bearer '+seat.token,'content-type':'application/json'},
      body:JSON.stringify({protocol:'wob-coop-2',content:'wob.base@1+wob.ember@1+world@4',action,...extra})})
    assert.equal(res.status,200)
    return res.json()
  }
  assert.equal((await send()).heroes.length,6)
  await send({},{seq:1,command:'burst'});game.step()
  for(let i=0;i<35;i++){await send({travel:'wob.ember:reach'});game.step()}
  assert.equal((await send()).heroes[3].regionId,'wob.ember:reach')
  assert.equal(seat.ack,1)
  handoff=true
  await visit(seat)
  assert.equal((await send()).heroes[3].contract.place,'wob.ember:reach')
}finally{clearInterval(timer);s.close();rmSync(dir,{recursive:true,force:true,maxRetries:3})}
