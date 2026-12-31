import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {setTimeout as sleep} from 'node:timers/promises'
import {Rooms,serve} from '../../rooms/service.mjs'

const html=readFileSync('rooms/game.txt','utf8')
const source=html.split('<script id="gameCode">')[1].split('</script>')[0]
const origin='https://friends.example'
const pass=crypto.randomUUID()
const build='aaaaaaaaaaaaaaaa'

function service(){
 const sockets=[]
 const env={ROOM_PASS:pass}
 const ctx={getWebSockets:()=>sockets,storage:{async setAlarm(){}}}
 function phone(){
   const ws={readyState:1,history:[],state:{state:'new',expires:Date.now()+10000},
     serializeAttachment(value){this.state=structuredClone(value)},
     deserializeAttachment(){return structuredClone(this.state)},
     close(code){this.code=code;this.readyState=3},
     send(data){this.history.push(data)},
     // Fresh instance on every frame simulates a hibernating room.
     input(data){new Rooms(ctx,env).webSocketMessage(this,data)},
     hello(fields){this.input(JSON.stringify({build,...fields}))}
   }
   sockets.push(ws)
   return ws
 }
 function make(){const h=phone();h.hello({pass});return h}
 function join(h){const g=phone();g.hello({id:h.history[0]});return g}
 return {phone,make,join,hub:new Rooms(ctx,env)}
}
test('Rooms edition is same-origin, fail-closed and independent of WebRTC',async()=>{
 const run=(path='/',options={},env={ROOM_PASS:pass})=>serve(new Request(origin+path,options),env,html)
 assert.equal(run('/',{},{}).status,503)
 assert.equal(run('/pair',{headers:{Origin:'https://other.example',Upgrade:'websocket'}}).status,403)
 assert.equal(run('/pair').status,403)
 assert.equal(run('/?join=123').status,403)
 assert.equal(run('/other').status,404)
 const normal=run()
 assert.equal(normal.status,200)
 const page=await normal.text()
 assert(page.includes('connect-src wss://friends.example;'))
 assert(!page.includes('ROOM_ENDPOINT')&&!page.includes(pass))
 assert.equal(normal.headers.get('Cache-Control'),'no-store')
 assert(!source.includes('RTCPeerConnection')&&!source.includes('stun.cloudflare.com'))
 assert(Buffer.byteLength(page)<512000)
})
test('Only invited guests and matching builds can join, once',()=>{
 const {phone,make,join}=service(),bad=phone()
 bad.hello({pass:'wrong'})
 assert.equal(bad.code,4001)
 const h=make(),id=h.history[0],old=phone()
 old.hello({id,build:'bbbbbbbbbbbbbbbb'})
 assert.equal(old.code,4004)
 const g=join(h)
 assert.equal(g.history[0],'PLAY')
 assert.equal(h.history[1],'PLAY')
 assert.equal(join(h).code,4002)
 const other=make(),extra=join(other)
 const packet=new ArrayBuffer(56)
 h.input(packet)
 assert.equal(g.history.at(-1),packet)
 assert.equal(extra.history.length,1)
 g.input(packet)
 assert.equal(h.history.at(-1),packet)
 assert.equal(other.history.length,2)
})
test('Unopened, consumed and idle rooms expire, even after hibernation',async()=>{
 const {phone,make,join,hub}=service(),h=make(),pending=phone()
 pending.state.expires=h.state.expires=0
 assert.equal(join(h).code,4002)
 const active=make(),g=join(active)
 g.state.expires=0
 await hub.alarm()
 assert.equal(h.code,4006)
 assert.equal(pending.code,4006)
 assert.equal(g.code,4006)
 assert.equal(active.code,4005)
})
test('Bad messages, flooding and leaving end only the affected pair',()=>{
 for(const how of ['large','text','flood','leave']){
   const {make,join,hub}=service(),h=make(),g=join(h),unrelated=make()
   if(how==='large')g.input(new ArrayBuffer(25001))
   if(how==='text')g.input('text')
   if(how==='flood')for(let i=0;i<181;i++)g.input(new ArrayBuffer(40))
   if(how==='leave'){g.close(1000);hub.webSocketClose(g)}
   assert.equal(h.code,4005)
   assert.equal(g.readyState,3)
   assert.equal(unrelated.readyState,1)
 }
})

function tab(){
 const els=new Map(),el=id=>{
   if(!els.has(id))els.set(id,{value:'',focus(){},querySelector(){return el('title')},replaceChildren(){}})
   return els.get(id)
 }
 return runInNewContext(source+`
 ;({pipe,bind(c,h,cb){connection=c;host=h;attach=(_,ch)=>{c.ch=ch;ch.onmessage=cb};lost=()=>{c.lost=true;clearTimeout(c.silence)}},ticket,encodeKey})`,
 {window:{addEventListener(){},scrollTo(){}},document:{getElementById:el,addEventListener(){},querySelectorAll:()=>[]},
   location:{origin,hash:''},setTimeout,clearTimeout,Uint8Array,ArrayBuffer,crypto,URL,structuredClone,TextEncoder,TextDecoder,atob,btoa})
}
test('Bundled adapters keep ordered packets private, reject altered links and close on invalid frames',async()=>{
 const a=tab(),b=tab()
 const raw=crypto.getRandomValues(new Uint8Array(32))
 const link=origin+'/#play='+crypto.randomUUID()+'.'+a.encodeKey(raw)
 assert.equal(a.ticket(link).bytes.join(),raw.join())
 for(const bad of [link+'x',link.slice(0,-1),link.replace('friends','elsewhere')])assert.throws(()=>a.ticket(bad))
 const {make,join}=service()
 const h=make(),g=join(h)
 const ends=[]
 for(const [tab,seat,server] of [[a,true,h],[b,false,g]]){
   const socket={bufferedAmount:0,send:buf=>server.input(buf.buffer)}
   const conn={pc:socket}
   const received=[]
   const key=await crypto.subtle.importKey('raw',tab.ticket(link).bytes,'AES-GCM',false,['encrypt','decrypt'])
   // Replace the game channel consumer only, to observe the decrypted stream.
   tab.bind(conn,seat,e=>received.push(e.data))
   tab.pipe(conn,socket,key,h.history[0])
   server.send=data=>{server.history.push(data);socket.onmessage({data})}
   ends.push({socket,conn,received})
 }
 try{
   const frames=['+Mira','+'+'a'.repeat(4095)+'\ud83c','!\udf32',...Array.from({length:25},(_,i)=>'!Rowan-'+i)]
   for(const message of frames)ends[0].conn.ch.send(message)
   ends[1].conn.ch.send('!Mira-Input')
   for(let t=0;t<200&&ends[1].received.length!==frames.length;t++)await sleep(5)
   assert.deepEqual(ends[1].received,frames)
   assert.deepEqual(ends[0].received,['!Mira-Input'])
   for(const buf of g.history.slice(1))assert(!new TextDecoder().decode(buf).includes('Rowan'))
   ends[1].socket.onmessage({data:g.history.at(-1)})
   for(let t=0;t<100&&!ends[1].conn.lost;t++)await sleep(5)
   assert(ends[1].conn.lost)
   assert.equal(ends[1].received.length,frames.length)
 }finally{for(const {conn} of ends)clearTimeout(conn.silence)}
})
