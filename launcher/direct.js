// Two browser peers on this device. No game data, external service or save access.
$('loop').onclick=e=>busy(e.currentTarget,async()=>{
 const say=s=>$('result').textContent=s
 let a,b,t,stage='local offer'
 say('Testing a game channel on this device…')
 try{
   version()
   a=new RTCPeerConnection(peerConfig('near'))
   b=new RTCPeerConnection(peerConfig('near'))
   const ch=a.createDataChannel('Test')
   let ok
   const done=new Promise(r=>{ok=r;t=setTimeout(()=>r(false),36000)})
   ch.onopen=()=>ch.send('Mira')
   ch.onmessage=e=>ok(e.data==='Rowan')
   b.ondatachannel=e=>{const other=e.channel;other.onmessage=m=>{if(m.data==='Mira')other.send('Rowan')}}
   const pair=async()=>{
     await b.setRemoteDescription(await gather(a,await a.createOffer()))
     stage='local reply'
     await a.setRemoteDescription(await gather(b,await b.createAnswer()))
     stage='data exchange'
     return done
   }
   say(await Promise.race([pair(),done])?'PASS · This browser exchanged data locally. You can now try two devices.':'Local test timed out during '+stage+'. You can still try joining a game.')
 }catch{say('Local test stopped during '+stage+'. Try a room link if available.')}
 finally{clearTimeout(t);a?.close();b?.close()}
})
function version(){
 if(!window.RTCPeerConnection||!window.CompressionStream||!window.DecompressionStream||!crypto?.randomUUID)
   fail('This browser cannot prepare a direct invitation. Open the file in an updated browser or use a hosted room link.')
}
// Only allow fixed labels, durations and counts in the shareable summary.
function routes(d){
 if(!d)return '–'
 const s=d.sdp||''
 return ['host','srflx','relay'].map(k=>(s.match(new RegExp('^a=candidate:.* typ '+k+'\\b','gm'))||[]).length).join('/')
}
function linkReport(c,why){
 const p=c.pc,i=p.iceConnectionState,age=Math.round((performance.now()-c.start)/1000)
 const phase=c.phase||'prepare'
 const msg=why==='EXPIRED'?(host?'The invite expired before a reply was accepted.':'The reply expired while waiting for the host.'):
 why==='EMPTY'?'This browser found no routes.':
 why==='SETUP'?'The browser could not prepare the connection.':
 why==='REPLY'?'The browser could not apply the reply.':
 i==='failed'?'No direct route opened. A hosted room link may work if available.':
 why==='LIMIT'?'The host waited 40 seconds after accepting the reply.':
 why==='DROP'?'The connection was interrupted for 15 seconds.':'The connection stopped before the game opened.'
 setProgress(msg+' Try again with fresh codes. Keep both games visible.')
 const flag=host?'HOST':'GUEST'
 $('trace').textContent=[flag,c.route,phase,why,age+'s',c.sent==null?'':'code+'+Math.round((performance.now()-c.sent)/1000)+'s',
 c.accepted==null?'':'reply+'+Math.round((performance.now()-c.accepted)/1000)+'s','ICE '+i,'peer '+p.connectionState,'channel '+(c.ch?.readyState||'none'),
 'local '+routes(p.localDescription),'other '+routes(p.remoteDescription),c.hidden?'tab hidden earlier':'',
 c.lookup?'lookup '+c.lookup:'',c.paired?'route found earlier':''].filter(Boolean).join(' · ')
 $('summary').hidden=false
 $('copyTrace').textContent='Copy connection report'
}
$('copyTrace').onclick=async()=>{
 try{await navigator.clipboard.writeText($('trace').textContent);$('copyTrace').textContent='Report copied ✓'}
 catch{$('copyTrace').textContent='Screenshot just the report above'}
}
function explain(){
 const mode=$('route').value
 $('relay').hidden=mode!=='relay'
 $('explain').textContent=mode==='near'?'Stay on the same local network. No internet service is contacted.':
 mode==='away'?'Works as a test on one hotspot or different networks. Cloudflare sees your public address to help find a direct route. No relay is used.':
 'Both players need temporary TURN access from a trusted provider. Only relay routes are used. Details stay out of the codes.'
}
$('route').onchange=explain
function setup(){
 disconnect()
 page('connect')
 $('heading').textContent=host?'Invite a friend':'Join a friend'
 $('role').textContent=host?'You keep the save · Seed '+room.w.seed+' · Tick '+room.durable+'. Your friend opens the same launcher and chooses Join.':'Your friend keeps the save. Choose the same network option, then paste their code.'
 $('exitSetup').textContent=host?'← Keep saved world and leave':'← Home'
 $('route').value='near'
 $('network').hidden=false
 $('summary').hidden=true
 $('network').disabled=false
 $('incoming').value=''
 $('send').hidden=$('again').hidden=true
 $('receive').hidden=host
 $('pasteLabel').textContent='1 · Paste their invite'
 $('connect').insertBefore($('receive'),$('make'))
 $('make').textContent=host?'Make invite':'Make reply'
 $('make').hidden=false
 $('make').disabled=false
 $('copy').textContent=host?'Copy invite':'Copy reply'
 setProgress('')
 explain()
}
$('again').onclick=setup
function timeout(c,ms){
 clearTimeout(c.deadline)
 c.deadline=setTimeout(()=>lost(c,ms===40000?'LIMIT':ms===300000?'EXPIRED':'DROP'),ms)
}
async function begin(){
 version()
 const route=$('route').value
 const config=peerConfig(route,{urls:$('url').value.trim(),username:$('user').value,credential:$('secret').value})
 const c=connection={pc:new RTCPeerConnection(config),id:crypto.randomUUID(),route}
 const pc=c.pc
 c.start=performance.now()
 pc.onicecandidateerror=e=>{if(Number.isInteger(e.errorCode))c.lookup=e.errorCode}
 pc.oniceconnectionstatechange=()=>{
   if(['connected','completed'].includes(pc.iceConnectionState))c.paired=true
 }
 $('network').disabled=true
 $('secret').value=$('user').value=''
 setProgress('Looking for a route…')
 pc.onconnectionstatechange=()=>{
   if(connection!==c)return
   if(['failed','closed'].includes(pc.connectionState))lost(c,'PEER')
   else if(pc.connectionState==='disconnected'){
     $('connection').textContent='Connection interrupted…'
     timeout(c,15000)
   }else if(pc.connectionState==='connected'&&online){
     clearTimeout(c.deadline)
     $('connection').textContent=host?'Rowan · Hosting':'Mira · Joined'
   }
 }
 try{
   if(host)attach(c,pc.createDataChannel('Ash Camp'))
   else{
     const invite=await readCode(buildID,route,'offer',$('incoming').value)
     if(connection!==c)return
     c.phase='invite-read'
     c.id=invite.id
     pc.ondatachannel=e=>attach(c,e.channel)
     await pc.setRemoteDescription(invite.description)
   }
   const description=await gather(pc,host?await pc.createOffer():await pc.createAnswer())
   const code=await makeCode(buildID,route,c.id,description)
   if(connection!==c||online)return
   c.phase=host?'invite-ready':'reply-ready'
   c.sent=performance.now()
   $('outgoing').value=code
   $('send').hidden=false
   $('copyLabel').textContent=host?'1 · Send your invite privately':'2 · Send this reply back privately'
   $('receive').hidden=!host
   $('incoming').value=''
   $('again').hidden=false
   $('make').hidden=!host
   if(host){
     $('finish').before($('receive'),$('make'))
     $('pasteLabel').textContent='2 · Paste their reply'
     $('make').textContent='Connect'
   }
   setProgress(host?'Keep this tab open until your friend replies.':'Send your reply now. Return to this tab before the host presses Connect.')
   timeout(c,300000)
 }catch(e){
   if(connection!==c)return
   if(e.message?.startsWith('No connection route'))return lost(c,'EMPTY')
   if(c.phase==='invite-read'||host)return lost(c,'SETUP')
   setup()
   throw e
 }
}
async function finish(c){
 const answer=await readCode(buildID,c.route,'answer',$('incoming').value,c.id)
 if(c!==connection)return
 c.phase='reply-read'
 try{await c.pc.setRemoteDescription(answer.description)}catch{return lost(c,'REPLY')}
 c.phase='connecting'
 c.accepted=performance.now()
 if(c!==connection||online)return
 $('incoming').value=''
 $('make').hidden=$('receive').hidden=$('send').hidden=true
 setProgress('Connecting… Both friends should keep this window open.')
 timeout(c,40000)
}
$('make').onclick=e=>busy(e.currentTarget,()=>connection?finish(connection):begin())
