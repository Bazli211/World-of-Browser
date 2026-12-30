// One offer, one answer, one ordered data channel. No public lobby.
const utf=new TextEncoder()
const fail=msg=>{throw Error(msg)}
const bad='That code looks incomplete. Copy the whole message and try again.'
const msgMax=24576
export function peerConfig(mode,turn={}){
 if(mode==='near')return {iceServers:[]}
 if(mode==='away')return {iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]}
 if(mode!=='relay'||!/^turns?:[a-z0-9.-]+:\d{1,5}(\?transport=(udp|tcp))?$/i.test(turn.urls)||!turn.username||!turn.credential)
   fail('Use a TURN address, port and temporary access details from your relay provider.')
 return {iceServers:[{urls:turn.urls,username:turn.username,credential:turn.credential}],iceTransportPolicy:'relay'}
}
async function streamBytes(bytes,filter,limit){
 const reader=new Blob([bytes]).stream().pipeThrough(filter).getReader(),items=[]
 let total=0
 for(;;){
   const {done,value}=await reader.read()
   if(done)break
   total+=value.length
   if(total>limit){await reader.cancel();fail(bad)}
   items.push(value)
 }
 return new Uint8Array(await new Blob(items).arrayBuffer())
}
export async function makeCode(build,mode,id,{type,sdp}){
 const raw=utf.encode(JSON.stringify([build,mode,id,type,sdp]))
 if(raw.length>msgMax)fail('Too many connection routes. Try another network.')
 const zip=await streamBytes(raw,new CompressionStream('gzip'),msgMax)
 return (type==='offer'?'WOB-INVITE-':'WOB-REPLY-')+btoa(String.fromCharCode(...zip)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
export async function readCode(build,mode,type,input,expected){
 if(input.length>36000)fail(bad)
 const code=input.replace(/\s/g,''),prefix=type==='offer'?'WOB-INVITE-':'WOB-REPLY-'
 if(!code.startsWith(prefix))fail(type==='offer'?'Paste an invite from the host.':'Paste the reply from your friend.')
 let data
 try{
   const bytes=Uint8Array.from(atob(code.slice(prefix.length).replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
   data=JSON.parse(new TextDecoder().decode(await streamBytes(bytes,new DecompressionStream('gzip'),msgMax)))
 }catch{fail(bad)}
 if(!Array.isArray(data)||data.length!==5)fail(bad)
 const [tag,route,id,kind,sdp]=data
 if(tag!==build)fail('Different game versions. Open the same Friends file and try again.')
 if(route!==mode)fail('Both friends must select the same connection option. Check with the host.')
 if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||kind!==type||typeof sdp!=='string'||
   !/^v=0\r\n/.test(sdp)||sdp.match(/^m=/gm)?.length!==1||!/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(sdp)||
   !/^a=fingerprint:sha-256 /m.test(sdp)||!/^a=candidate:/m.test(sdp))fail(bad)
 if(expected&&expected!==id)fail('That reply belongs to another invitation. Ask for a new reply.')
 return {id,description:{type,sdp}}
}
export async function gather(pc,description){
 await pc.setLocalDescription(description)
 if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
   const finish=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',change);resolve()}
   const change=()=>{if(pc.iceGatheringState==='complete'||pc.signalingState==='closed')finish()}
   const timer=setTimeout(finish,10500)
   pc.addEventListener('icegatheringstatechange',change)
   change()
 })
 if(pc.signalingState==='closed')fail('Connection closed.')
 const {sdp,type}=pc.localDescription
 if(!/^a=candidate:/m.test(sdp))fail('No connection route found. Check your network or relay and try again.')
 return {type,sdp}
}
// A remote request is always Mira's. Never take a seat ID from the wire.
export function exchange(room,seat,request){
 try{
   if(!Number.isSafeInteger(request?.id)||request.id<=0||utf.encode(JSON.stringify(request.body)).length>1024)fail('Invalid command')
   return {id:request.id,status:200,body:room.exchange(room.seats[seat],request.body)}
 }catch(e){return {id:request?.id,status:e.status||400}}
}
// Keep SCTP writes small even for a full streamed keyframe.
export function sendFrame(ch,value){
 const text=JSON.stringify(value)
 if(ch.readyState!=='open'||ch.bufferedAmount>524288||text.length>280000)fail('Connection busy')
 for(let i=0;i<text.length;i+=4096)ch.send((i+4096<text.length?'+':'!')+text.slice(i,i+4096))
}
export function receiver(limit,done){
 let text='',parts=0
 return piece=>{
   if(typeof piece!=='string'||piece.length<2||piece.length>4097||!['+','!'].includes(piece[0])||
     ++parts>70||text.length+piece.length-1>limit)fail('Invalid frame')
   text+=piece.slice(1)
   if(piece[0]==='!'){
     const result=JSON.parse(text)
     text='';parts=0
     done(result)
   }
 }
}
