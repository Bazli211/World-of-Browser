import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import {Room,runeManifest,runeProtocol} from '../../host/large/room.mjs'
import {sharedGame} from '../../host/large/standard.mjs'
import {encode,decode} from '../../src/persistence/codec.ts'
import {peerConfig,makeCode,readCode,exchange,receiver,sendFrame} from '../../launcher/link.mjs'
import {apply} from '../../host/large/wire.mjs'

const html=readFileSync('Friends.html','utf8')
const raw=html.split('<script id="gameCode">')[1].split('</script>')[0]
const tools={crypto,TextEncoder,TextDecoder,DOMException,performance,structuredClone,btoa,atob,setTimeout,clearTimeout,AbortController}
const runtime=new Script(raw.split('// No networking until')[0]+'\n;({modules,soloFile,buildID,clientHTML})').runInNewContext(tools)
const {modules:m,buildID}=runtime
test('Both standalone builds and offline multiplayer runtime',()=>{
 assert(Buffer.byteLength(html)<=512000)
 assert.equal(runtime.soloFile.map(s=>typeof s==='string'?s:raw.slice(...s)).join(''),readFileSync('Standard.html','utf8'))
 assert(!/https?:\/\/|node:[a-z]|import\(/.test(runtime.clientHTML))
 assert(!/node:[a-z]/i.test(raw))
 assert.equal(m.room.runeManifest,runeManifest)
 assert.equal(m.room.runeProtocol,runeProtocol)
 new Script(html.split('<script>')[1].split('</script>')[0])
})
const id=crypto.randomUUID(),sdp='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=fingerprint:sha-256 EXAMPLE\r\na=candidate:example\r\n'
test('No external service in local play, STUN is opt-in, relay credentials are local settings',()=>{
 assert.deepEqual(peerConfig('near'),{iceServers:[]})
 assert.equal(peerConfig('away').iceServers[0].urls,'stun:stun.cloudflare.com:3478')
 const turn={urls:'turns:relay.example.org:5349',username:'u',credential:'t'}
 assert.deepEqual(peerConfig('relay',turn),{iceServers:[turn],iceTransportPolicy:'relay'})
 assert.throws(()=>peerConfig('relay'))
 assert.throws(()=>peerConfig('relay',{...turn,urls:'https://example.org'}))
})
for(const mode of ['near','away','relay'])test('Private code round trip and wrong build, route, type, media, stale reply · '+mode,async()=>{
 for(const type of ['offer','answer']){
   const pack=(s=sdp)=>makeCode(buildID,mode,id,{type,sdp:s})
   const code=await pack()
   const read=s=>readCode(buildID,mode,type,s,id)
   assert.deepEqual(await read(code.slice(0,26)+'\n '+code.slice(26)),{id,description:{type,sdp}})
   await assert.rejects(readCode(buildID,mode,type,code,crypto.randomUUID()),/another invitation/)
   await assert.rejects(readCode('previous',mode,type,code),/versions/)
   await assert.rejects(readCode(buildID,mode==='near'?'away':'near',type,code))
   await assert.rejects(readCode(buildID,mode,type==='offer'?'answer':'offer',code))
   await assert.rejects(read(code.slice(0,-6)))
   await assert.rejects(read(await pack(sdp+'m=audio 0 foo\r\n')))
   await assert.rejects(read(await pack(sdp.replace('a=candidate:',''))))
   await assert.rejects(pack('x'.repeat(25000)))
 }
})
test('Fragmented view and backpressure, bounded guest request',()=>{
 let copy
 const add=receiver(280000,m=>copy=m)
 const frame={ok:'x'.repeat(8192)+'🌲'+'a'.repeat(253000)}
 sendFrame({send:add,readyState:'open',bufferedAmount:0},frame)
 assert.deepEqual(copy,frame)
 assert.throws(()=>sendFrame({send:add,readyState:'open',bufferedAmount:800000},frame),/busy/)
 assert.throws(()=>receiver(2048,()=>{})('+'+'x'.repeat(2049)))
 assert.throws(()=>add('?bad'))
})
function start(a,b,size=128){
 const draft=m.frontier.prepareFrontier(21,size,'Rowan',a,0,true,'encounters',true,b)
 while(!draft.stage.slice()){}
 return draft.finish()
}
test('Guest cannot submit a host action. Two distinct seats, even after replacing a peer.',()=>{
 const r=new m.room.Room(start(1,0),undefined,true)
 const call=(i,data)=>exchange(r,i,{id:1,body:{protocol:runeProtocol,manifest:runeManifest,...data}})
 const h=call(0,{join:''}).body,g=call(1,{join:''}).body
 assert.deepEqual([h.id,g.id],[1,4])
 assert.equal(call(1,{binding:h.binding,control:h.control}).status,403)
 assert.equal(call(1,{join:'',seat:0}).status,400)
 assert.equal(call(1,{join:'x'.repeat(1024)}).status,400)
 const again=call(1,{join:g.control}).body
 assert.equal(again.id,4)
 assert.notEqual(again.binding,g.binding)
 assert.equal(call(1,{binding:g.binding,control:g.control}).status,403)
})
for(const [a,b,size] of [[0,0,128],[1,0,256],[0,1,256],[1,1,1000]])test('Bundled host follows Node, both heroes · '+[a,b,size],async()=>{
 const offline=new m.room.Room(start(a,b,size),undefined,true)
 const node=new Room(sharedGame(21,size,'encounters',true,a,b),undefined,true)
 const peer=[node,offline].map(room=>{
  const base={protocol:runeProtocol,manifest:runeManifest}
  const seats=room.seats.map(s=>room.exchange(s,{...base,join:''},0))
  return t=>seats.map(({binding,control},i)=>{
    const active=t>0,id=room.seats[i].id,ctx=room.seats[i].ctx
    const input=active?{ctx,n:t,a:{dx:t%13<4?1:0,dy:0,attack:t%5<4}}:null
    const res=room.exchange(room.seats[i],{...base,binding,control,rev:0,cursor:0,part:'',index:0,input,order:null},t*100)
    const state=apply(null,JSON.parse(JSON.stringify(res)),binding)
    assert.equal(state.view.self.id,id)
    return state.hash
  })
 })
 for(let t=0;t<120;t++){
   assert.deepEqual([...peer[0](t)],[...peer[1](t)])
   for(const r of [node,offline])assert(r.step(t*100))
   assert.equal(JSON.stringify(offline.lastEffects),JSON.stringify(node.lastEffects))
 }
 const raw=await m['persistence/codec'].encode(offline.w)
 assert.equal(raw,await encode(node.w))
 assert.equal(await encode(await decode(raw)),raw)
})
