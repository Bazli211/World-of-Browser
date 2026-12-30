// Run the distributed file. Separate Chrome processes and profiles, no HTTP server.
import {chrome} from '../large/chrome.mjs'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir,networkInterfaces} from 'node:os'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'

const root=mkdtempSync(join(tmpdir(),'wob-friends-'))
const url=pathToFileURL(resolve('Friends.html')).href
const options={selector:'#host',preload:'window.confirm=()=>true; window.faults=[]; window.addEventListener("error",e=>faults.push(e.message)); window.addEventListener("unhandledrejection",e=>faults.push(String(e.reason)))'}
const relay=process.env.FRIENDS_TEST_RELAY,nat=!!process.env.WOB_NET
let processTURN,details
const routed=nat&&process.env.WOB_ROUTE==='stun'
const results=[]
const passed=label=>{results.push(label);console.log('PASS',label)}
async function fixture(){
 const address=nat?'10.99.0.1':Object.values(networkInterfaces()).flat().find(i=>i.family==='IPv4'&&!i.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))?.address
 assert(address,'Needs CI private IPv4 address')
 processTURN=spawn(relay,[address],{stdio:['pipe','pipe','inherit']})
 const credential=randomUUID()
 processTURN.stdin.write(credential+'\n')
 const port=await Promise.race([once(processTURN.stdout,'data').then(([p])=>+p),once(processTURN,'exit').then(()=>0),sleep(5000,0)])
 assert(port>0&&port<65536,'TURN fixture start')
 // In the isolated transit network substitute just the STUN endpoint. Leave
 // the browser, offer, answer, candidate selection and game intact.
 if(routed)options.preload+=`;window.RTCPeerConnection=new Proxy(window.RTCPeerConnection,{
   construct(RTC,[config]){
     if(config.iceServers.length!==1||config.iceServers[0].urls!=='stun:stun.cloudflare.com:3478')throw Error('Expected internet mode')
     return new RTC({iceServers:[{urls:'stun:10.99.0.1:${port}'}]})
   }
 })`
 details={url:'turn:'+address+':'+port,user:'test',secret:credential}
}
async function wait(t,expr,label,ms=20000){
 const until=Date.now()+ms
 do{
   if(await t.evaluate('!!('+expr+')'))return
   await sleep(80)
 }while(Date.now()<until)
 const report=await t.evaluate("JSON.stringify([window.faults,...['error','progress','connection','reason'].map(id=>document.getElementById(id)?.textContent),typeof room!=='undefined'&&room?.seats.map(s=>[s.gen,s.sample])])")
 throw Error(label+' timed out. '+report.slice(0,550))
}
const act=(t,code)=>t.evaluate('(()=>{'+code+'})()')
const click=(t,id)=>act(t,"$('"+id+"').click()")
async function snap(t,name){
 const pic=await t.invoke('Page.captureScreenshot',{format:'png'})
 writeFileSync('friends-proof/'+name+'.png',Buffer.from(pic.data,'base64'))
}
async function setRoute(t,route){
 await act(t,"$('route').value='"+route+"';explain()")
 if(route==='relay')await act(t,"for(const [k,v] of Object.entries("+JSON.stringify(details)+"))$(k).value=v")
}
async function transfer(t,other){
 await wait(t,"!$('send').hidden&&$('outgoing').value.length>30",'pairing code')
 if(nat){
   // Report only types and counts, never SDP, codes or pairing material.
   const types=await t.evaluate("connection.pc.localDescription.sdp.split('\\r\\n').filter(s=>s.startsWith('a=candidate:')).map(s=>s.split(' ')[7])")
   console.log('ICE candidate types',types)
   assert(types.includes(routed?'srflx':'relay'))
 }
 const value=await t.evaluate("$('outgoing').value")
 await act(other,"$('incoming').value="+JSON.stringify(value))
 await click(other,'make')
}
async function stats(t){
 return t.evaluate("(async()=>{const s=await connection.pc.getStats();const p=[...s.values()].find(v=>v.type==='candidate-pair'&&v.state==='succeeded'&&v.nominated);return p&&s.get(p.localCandidateId).candidateType})()")
}
async function traversed(t,other){
 // No route between the home subnets. Require the selected remote address
 // to be the other simulated gateway, never a relay or shared interface.
 const path=await t.evaluate("(async()=>{const s=await connection.pc.getStats();const p=[...s.values()].find(v=>v.type==='candidate-pair'&&v.state==='succeeded'&&v.nominated);const c=s.get(p.remoteCandidateId);return [c.address,c.candidateType]})()")
 assert.equal(path[0],'10.99.0.'+other)
 assert(['srflx','prflx'].includes(path[1]))
}
async function pair(h,g,route){
 await click(g,'join')
 for(const t of [h,g])await setRoute(t,route)
 await click(h,'make')
 await transfer(h,g)
 await transfer(g,h)
 await wait(h,"online&&!$('session').hidden",'host '+route,28000)
 await wait(g,"online&&!$('session').hidden",'guest '+route,28000)
 await wait(h,"room.seats.every(s=>s.sample>2)",'two-seat input')
 for(const t of [h,g]){
   const type=await stats(t)
   assert(type)
   if(route==='relay')assert.equal(type,'relay')
   if(route==='near')assert.equal(type,'host')
   assert.equal(await t.evaluate("$('outgoing').value.length+$('incoming').value.length+$('secret').value.length"),0)
 }
 if(nat&&!routed)passed('two isolated home networks · traffic restricted to the TURN fixture')
 if(routed){
   await traversed(h,42)
   await traversed(g,41)
   passed('two isolated home networks · both selected the opposite gateway with no relay')
 }
 assert(await g.evaluate("!room&&!writer&&!store&&$('export').hidden"))
 passed(route+' · two players connected, both sending gameplay input')
}
async function control(h,g){
 const key=(type)=>g.invoke('Input.dispatchKeyEvent',{type,key:'d',code:'KeyD',windowsVirtualKeyCode:68})
 await act(g,"document.querySelector('iframe').contentWindow.focus()")
 await key('keyDown')
 try{await wait(h,'room.seats[1].held?.a.dx===1','Mira right input',4000)}finally{await key('keyUp')}
 await wait(h,'room.seats[1].held?.a.dx===0','Mira release',4000)
 passed('Mira keyboard press and release received by host')
}
const host=join(root,'host'),guest=join(root,'guest')
let saved,id,tick
mkdirSync('friends-proof',{recursive:true})
try{
 if(relay)await fixture()
 await chrome(host,async tab=>{
   const h=await tab(url,options)
   assert.deepEqual(await h.evaluate("faults"),[])
   await snap(h,'welcome')
   const solo=await tab(url,{...options,offline:true})
   await click(solo,'solo')
   await wait(solo,"document.getElementById('creator')",'offline creator')
   assert.deepEqual(await solo.evaluate('faults'),[])
   await solo.close()
   passed('offline solo character creator')
   await click(h,'host')
   await click(h,'createRoom')
   await wait(h,"room&&!$('connect').hidden",'browser world')
   await chrome(guest,async other=>{
     const g=await other(url,{...options,mobile:true})
     await snap(g,'narrow')
     await click(g,'join')
     await act(g,"$('incoming').value='bad';$('make').click()")
     await wait(g,"$('error').textContent&&!connection&&!$('network').disabled",'invalid invite')
     await click(g,'exitSetup')
     passed('invalid invite recovery')
     await pair(h,g,routed?'away':relay?'relay':'near')
     await control(h,g)
     await wait(h,"room.w.tick>=10",'playing')
     await snap(h,'host')
     await snap(g,'guest')
     await wait(h,'room.durable>=50','verified autosave')
     passed('verified browser checkpoint')
     if(!relay){
       const prev=await h.evaluate('room.w.tick')
       await click(g,'end')
       await wait(h,'!online&&room.w.tick>'+prev+'+2','host kept playing')
       await click(h,'inviteAgain')
       await wait(h,"!$('connect').hidden&&!closing",'reinvite')
       await pair(h,g,'away')
       assert.deepEqual(await h.evaluate('room.seats.map(s=>s.gen)'),[2,2])
       passed('leave and reconnect with a fresh exchange')
     }
     assert.deepEqual(await g.evaluate('faults'),[])
     id=await h.evaluate('writer.id')
     await click(h,'end')
     await wait(h,"!room&&!$('home').hidden",'save and close')
     await wait(g,"!online&&!$('home').hidden",'guest notified')
     assert.deepEqual(await h.evaluate('faults'),[])
     saved=await h.evaluate("store.read("+JSON.stringify(id)+").then(r=>r.raw)")
     assert(typeof saved==='string'&&saved.length>100)
   })
 })
 await chrome(host,async tab=>{
   const t=await tab(url,options)
   await click(t,'resume')
   await wait(t,"$('records').firstElementChild&&!$('records').firstElementChild.disabled",'stored shared copy')
   await act(t,"$('records').firstElementChild.click()")
   await wait(t,"room&&!$('connect').hidden",'restored room')
   tick=await t.evaluate('room.w.tick')
   assert(tick>=50)
   assert.equal(await t.evaluate('writer.id'),id)
   assert.ok(await t.evaluate('writer.raw')===saved,'durable packet must match')
   passed('restart Chrome · recovered identical checkpoint at tick '+tick)
   await click(t,'exitSetup')
   await wait(t,'!room','back to menu')
   await click(t,'resume')
   await wait(t,"$('records').firstElementChild",'library')
   await act(t,"const dt=new DataTransfer();dt.items.add(new File(["+JSON.stringify(saved)+"],'friends.wob.json'));$('backup').files=dt.files;$('backup').dispatchEvent(new Event('change'))")
   await wait(t,"room&&!$('connect').hidden",'portable import')
   assert.notEqual(await t.evaluate('writer.id'),id)
   assert.equal(await t.evaluate('room.w.tick'),tick)
   assert.equal(await t.evaluate('store.list().then(r=>r.length)'),2)
   assert.deepEqual(await t.evaluate('faults'),[])
   passed('import shared backup into a second independent save')
   // A second writer takes over the imported copy. Exercise the same
   // save path as the timer, and prove a stale session cannot publish.
   await t.evaluate("store.takeover(writer.id).then(()=>true)")
   await t.evaluate("dirty=true;checkpoint()")
   assert(await t.evaluate("room.pause&&dirty&&!$('warning').hidden&&!$('quit').hidden"))
   assert(await t.evaluate("store.read(writer.id).then(r=>r.raw===writer.raw)"))
   await act(t,"window.confirm=()=>false;$('quit').click()")
   assert(await t.evaluate('!!room&&dirty'))
   await act(t,"window.confirm=()=>true;$('quit').click()")
   await wait(t,"!room&&!dirty&&!$('home').hidden",'confirmed exit')
   assert.equal(await t.evaluate('store.list().then(r=>r.length)'),2)
   passed('stale writer paused, storage preserved, explicit cancel and exit')
 })
}finally{
 processTURN?.stdin.end()
 writeFileSync('friends-proof/checks.json',JSON.stringify(results,null,2))
 rmSync(root,{recursive:true,force:true})
}
