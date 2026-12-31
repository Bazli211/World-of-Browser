// CI-only dependencies. Both friends use ordinary web pages. The service
// runs on loopback inside workerd and receives no provider credentials.
import assert from 'node:assert/strict'
import {chromium,webkit,firefox} from 'playwright'
import {setTimeout as sleep} from 'node:timers/promises'
import {writeFileSync,mkdirSync} from 'node:fs'
const origin='http://127.0.0.1:8787'
const pass=process.env.ROOM_PASS
assert(pass?.length>=24)
const browser=await chromium.launch()
const driver={webkit,firefox,chromium}[process.env.GUEST||'webkit']
const guestBrowser=await driver.launch()
const report=[],errors=[]
mkdirSync('friends-proof',{recursive:true})
function passed(check){report.push(check);console.log('OK',check)}
async function client(driver){
 const page=await driver.newPage({viewport:{width:1170,height:850}})
 await page.addInitScript(()=>{Object.defineProperty(window,'RTCPeerConnection',{value:undefined})})
 page.on('pageerror',e=>errors.push(e.name))
 page.on('dialog',d=>d.accept())
 page.setDefaultTimeout(20000)
 return page
}
const h=await client(browser),g=await client(guestBrowser)
// Poll from the driver. The page forbids evaluating code strings from
// inside its scripts, including injected waitForFunction predicates.
let stage='start'
async function wait(p,expr){
 stage='wait '+expr
 const until=Date.now()+20000
 do{
   if(await p.evaluate('!!('+expr+')'))return
   await sleep(50)
 }while(Date.now()<until)
 throw Error('Condition not reached')
}
function click(p,id){
 stage='click '+id
 return p.locator('#'+id).click()
}
async function link(){
 await h.fill('#secret',pass)
 await click(h,'make')
 await wait(h,"!$('send').hidden&&$('outgoing').value.includes('#play=')")
 const link=await h.inputValue('#outgoing')
 assert(link.startsWith(origin+'/#play=')&&!link.includes(pass))
 return link
}
async function pair(invitation){
 stage='open invitation'
 await g.goto(invitation)
 await wait(g,"!$('connect').hidden&&$('incoming').value")
 assert.equal(new URL(g.url()).hash,'')
 await click(g,'make')
 await wait(g,"online&&$('probeLine').textContent.startsWith('LIVE')")
 await wait(h,"online&&room.seats.every(s=>s.sample>2)&&$('probeLine').textContent.startsWith('ACK')")
 assert(await g.evaluate('!writer&&!store&&!room'))
 assert(await h.evaluate("!$('secret').value&&!$('outgoing').value"))
}
async function walk(){
 const x=await h.evaluate('room.w.heroes[3].x')
 const iframe=g.frames().find(f=>f!==g.mainFrame())
 stage='map pointer'
 await iframe.evaluate(`(()=>{
   const f=frameView,v=state.view,h=v.entities['h'+v.self.id],r=map.getBoundingClientRect()
   map.onpointerdown({clientX:r.left+(h.x-7-f.x+.5)*r.width/f.cols,clientY:r.top+(h.y-f.y+.5)*r.height/f.rows})
 })()`)
 await wait(h,'room.seats[1].walk&&room.w.heroes[3].x<'+x)
}
try{
 await h.goto(origin)
 await click(h,'host')
 await h.fill('#seed','1')
 await h.selectOption('#rowan','0')
 await h.selectOption('#mira','1')
 await click(h,'createRoom')
 await h.fill('#secret','wrong')
 await click(h,'make')
 await wait(h,"$('progress').textContent.includes('Check your host pass')")
 passed('Denied host pass before inviting')
 await click(h,'again')
 const invite=await link()
 await pair(invite)
 passed('Matching world, guest view and live input with WebRTC unavailable')
 stage='extra guest'
 const third=await client(browser)
 await third.goto(invite)
 await click(third,'make')
 await wait(third,"$('progress').textContent.includes('taken')")
 await third.close()
 passed('Used invitation does not replace either player')
 await walk()
 await click(g,'end')
 await wait(h,'!online&&!room.seats[1].walk&&!room.seats[1].held&&!room.pause')
 const [tick,x,hostX]=await h.evaluate('[room.w.tick,room.w.heroes[3].x,room.w.heroes[0].x]')
 stage='host walks alone'
 await h.evaluate("document.querySelector('iframe').contentWindow.focus()")
 await h.keyboard.down('d')
 try{await wait(h,'room.w.heroes[0].x>'+hostX)}finally{await h.keyboard.up('d')}
 await wait(h,'room.w.tick>'+tick+'+5&&room.durable>=50')
 assert.equal(await h.evaluate('room.w.heroes[3].x'),x)
 passed('Disconnect mid-walk, continued host ticks, guest stopped, verified checkpoint')
 await click(h,'inviteAgain')
 const fresh=await link()
 assert(fresh!==invite)
 await pair(fresh)
 passed('Fresh invitation restores play')
 await walk()
 await click(h,'inviteAgain')
 await wait(h,"!$('connect').hidden&&!closing&&!room.seats.some(s=>s.walk||s.held)")
 await wait(g,"!online&&!$('home').hidden")
 await pair(await link())
 await wait(h,'room.w.tick>'+tick+'+10&&!room.pause')
 passed('Reinvite in motion clears both walks')
 stage='backup and restore'
 const id=await h.evaluate('writer.id')
 await click(h,'end')
 await wait(h,"!room&&!$('home').hidden")
 const last=await h.evaluate("store.read("+JSON.stringify(id)+").then(r=>r.raw)")
 await h.reload()
 await click(h,'resume')
 await h.locator('#records button').first().click()
 await wait(h,"room&&!$('connect').hidden")
 assert(await h.evaluate("writer.raw==="+JSON.stringify(last)))
 passed('Reopen the exact portable world')
 assert.deepEqual(errors,[])
} catch(e) {
 for(const [label,page] of [['host',h],['guest',g]]){
   const state=await page.evaluate("['error','progress','probeLine','reason'].map(id=>document.getElementById(id)?.textContent)").catch(()=>[])
   console.error(label,state,errors)
 }
 // A failed navigation can include the private URL. Do not print it.
 const location=e.stack?.split('\n').find(s=>s.includes('rooms-browser.mjs:'))?.match(/rooms-browser\.mjs:\d+:\d+/)?.[0]
 const kind=['Content Security Policy','unsafe-eval','ReferenceError','TypeError','SyntaxError','Target closed','Timeout','Execution context was destroyed'].find(x=>e.message.includes(x))||e.name
 throw Error('Room check '+(report.length+1)+' at '+stage+' failed ('+kind+', '+location+')')
}finally{
 writeFileSync('friends-proof/rooms.json',JSON.stringify({engine:process.env.GUEST,report},null,2))
 await Promise.all([browser.close(),guestBrowser.close()])
}
