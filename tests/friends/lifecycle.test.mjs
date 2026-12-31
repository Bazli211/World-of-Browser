import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const raw=readFileSync('Friends.html','utf8').split('<script id="gameCode">')[1].split('</script>')[0]
function tab(){
 const nodes=new Map()
 function el(id){
   if(!nodes.has(id))nodes.set(id,{id,hidden:false,textContent:'',focus(){},replaceChildren(){},before(){},insertBefore(){},querySelector(){return el('title')}})
   return nodes.get(id)
 }
 let now=0
 const api=runInNewContext(raw+`
 ;({
   start(){
     const draft=prepareFrontier(1,128,'Rowan',0,0,true,'encounters',true,1)
     while(!draft.stage.slice()){}
     host=true
     room=new Room(draft.finish(),undefined,true)
     writer={async save(w){const back=await decode(await encode(w));return {tick:back.tick}}}
     room.durable=0
     return room
   },
   attach(){
     connection={pc:{close(){}}}
     const ch={label:'Ash Camp',readyState:'connecting'}
     attach(connection,ch);online=true;port={close(){}}
     return ch
   },apply:modules.wire.apply,step,wait:()=>saving,linkReport
 })`,{TextEncoder,TextDecoder,crypto,structuredClone,atob,btoa,performance:{now:()=>now},clearTimeout,clearInterval,
   confirm:()=>true,window:{addEventListener(){},scrollTo(){}},document:{getElementById:el,querySelectorAll:()=>[],addEventListener(){}}})
 return {api,button:el,advance(){now+=100;api.step()}}
}
for(const mode of ['close','error','invite-host-late','invite-guest-late'])test('In-flight guest walk · '+mode,async()=>{
 const {api,advance,button}=tab(),room=api.start(),ch=api.attach()
 function join(index){
   const seat=room.seats[index]
   const base={protocol:room.protocol,manifest:room.manifest}
   const {binding,control}=room.exchange(seat,{...base,join:''})
   let n=0,state
   function poll(dx,walk){
     const a=walk?{goal:{x:index?24:9,y:10}}:{dx,dy:0,attack:false}
     const packet=room.exchange(seat,{...base,binding,control,rev:state?.rev??0,cursor:state?.cursor??0,part:'',index:0,order:null,
       input:dx===undefined?null:{ctx:seat.ctx,n:++n,a,...(walk?{walk:1}:{})}})
     state=api.apply(state,JSON.parse(JSON.stringify(packet)),binding)
   }
   poll()
   return poll
 }
 let host=join(0),guest=join(1)
 host(1,true);guest(-1,true);advance()
 assert(room.seats.every(s=>s.walk))
 const before=room.w.tick,position=room.w.heroes[3].x
 if(mode.startsWith('invite')){
   await button('inviteAgain').onclick()
   assert(room.seats.every(s=>!s.walk&&!s.held&&!s.nav))
   api.attach()
   if(mode==='invite-guest-late')host=join(0)
   else guest=join(1)
 }else{
   if(mode==='close')ch.onclose()
   else ch.onerror()
   assert(room.seats[0].held&&room.seats[0].walk)
 }
 assert(!room.seats[1].walk&&!room.seats[1].held)
 advance()
 assert.equal(room.w.tick,before+1)
 if(mode==='invite-host-late')host=join(0)
 if(mode==='invite-guest-late')guest=join(1)
 for(let i=0;i<53;i++){
   host(i<3?1:0);advance()
   await api.wait()
 }
 assert(!room.pause)
 assert(room.durable>=50)
 assert.equal(room.w.heroes[3].x,position)
 if(!mode.startsWith('invite'))guest=join(1)
 guest(-1,true);advance()
 assert(room.seats[1].walk&&!room.pause)
})
test('Report separates invitation age from reply age without endpoint details',()=>{
 const {button,api}=tab()
 const description={sdp:'a=candidate:1 1 udp 1 192.0.2.1 1122 typ host\r\n'}
 api.linkReport({pc:{localDescription:description,connectionState:'failed',iceConnectionState:'failed'},start:-114000,sent:-114000,accepted:-3000},'PEER')
 const note=button('trace').textContent
 assert(note.includes('code+114s')&&note.includes('reply+3s'))
 assert(note.includes('local 1/0/0')&&!note.includes('192.0.2.1'))
})
test('A pair of slow local route checks can take longer than the old 18 second deadline',async()=>{
 let time=0,queue=[]
 const schedule=(fn,ms)=>{const item={fn,at:time+ms};queue.push(item);return item}
 const pcs=[],els={}
 class Peer{
   constructor(config){assert(!config.iceServers.length);pcs.push(this)}
   createOffer(){return {type:'offer',sdp:'v=0\r\na=candidate:local\r\n'}}
   createAnswer(){return {...this.createOffer(),type:'answer'}}
   setLocalDescription(d){this.localDescription=d}
   addEventListener(_,fn){schedule(()=>{this.iceGatheringState='complete';fn()},9500)}
   removeEventListener(){}
   createDataChannel(){return this.ch={send:data=>pcs[1].ch.onmessage({data})}}
   setRemoteDescription(d){
     if(d.type==='answer'){
       pcs[1].ch={send:data=>this.ch.onmessage({data})}
       pcs[1].ondatachannel({channel:pcs[1].ch})
       this.ch.onopen()
     }
   }
   close(){this.closed=true}
 }
 const ctx={crypto,TextEncoder,TextDecoder,performance,CompressionStream,DecompressionStream,RTCPeerConnection:Peer,
   setTimeout:schedule,clearTimeout:e=>{queue=queue.filter(t=>t!==e)},addEventListener(){},
   document:{getElementById:id=>els[id]??={},addEventListener(){},querySelectorAll:()=>[]}}
 ctx.window=ctx
 runInNewContext(raw,ctx)
 const p=els.loop.onclick({currentTarget:els.loop})
 for(let i=0;i<10;i++){
   await new Promise(setImmediate)
   if(!queue.length)break
   const event=queue.sort((a,b)=>a.at-b.at).shift()
   time=event.at
   event.fn()
 }
 await p
 assert.equal(time,19000)
 assert.match(els.result.textContent,/PASS/)
 assert(pcs.every(p=>p.closed))
})
