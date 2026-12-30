// No networking until someone explicitly asks to make an invite or reply.
const $=id=>document.getElementById(id)
const {Room,bindings}=modules.room
const {prepareFrontier}=modules.frontier
const {encode,decode,FILE_LIMIT}=modules['persistence/codec']
const {openVault}=modules['persistence/vault']
let store,writer,room,port,host=false,timer,connection,dirty=false,saving,closing=false,online=false
const error=s=>$('error').textContent=s||''
const setProgress=s=>$('progress').textContent=s
const storageProblem='Cannot open shared storage. Enable browser storage and use the same browser profile. Keep a portable backup.'
$('build').textContent='C.2 · '+buildID.slice(0,7)
function page(name){
 error('')
 $('lobby').hidden=name==='session'
 $('session').hidden=name!=='session'
 for(const node of document.querySelectorAll('.panel section'))node.hidden=node.id!==name
 $('help').hidden=name!=='home'
 window.scrollTo(0,0)
 if(name!=='session'){
   const title=$(name).querySelector('h2')
   title.tabIndex=-1
   title.focus({preventScroll:true})
 }
}
function busy(button,action){
 if(button.disabled)return
 button.disabled=true
 error('')
 return Promise.resolve().then(action).catch(e=>error(e.message)).finally(()=>button.disabled=false)
}
function offline(){
 // The solo build is local immutable application text. No connection data is used.
 const base=$('gameCode').textContent
 const html=soloFile.map(x=>typeof x==='string'?x:base.slice(...x)).join('')
 document.open()
 document.write(html.replace('<script>','<script>(()=>{').replace('<'+'/script>','\n})();<'+'/script>'))
 document.close()
}
$('solo').onclick=offline
$('help').onclick=()=>page('guide')
$('host').onclick=()=>page('create')
$('join').onclick=()=>{host=false;setup()}
function version(){
 if(!window.RTCPeerConnection||!window.CompressionStream||!window.DecompressionStream||!crypto?.randomUUID)
   fail('Open this file in a recent Chrome or Edge browser. Messaging app previews cannot host a world.')
}
async function database(){
 version()
 if(!store)try{store=await openVault('wob-friends-1')}catch{fail(storageProblem)}
 if(!store.writable)fail(storageProblem)
 return store
}
let change=0
async function activate(generation,session){
 if(change!==generation||room)return
 if(!session.selected)fail('Another tab opened a world. Choose your world again.')
 writer=session
 host=true
 room=new Room(writer.world,undefined,true)
 room.durable=writer.tick
 dirty=false
 if(writer.source==='fallback')room.notice='Recovered an older checkpoint. Export a backup.'
 setup()
}
function inspect(world){
 if(!world.progression)fail('Choose a two-player Runescript backup.')
 try{bindings(world)}catch{fail('This file does not contain two playable seats. Choose a shared backup.')}
}
async function adopt(world,generation){
 inspect(world)
 const db=await database()
 const draft=await db.preview(await encode(world))
 if(change===generation&&!room)await activate(generation,await draft.confirm())
}
$('createRoom').onclick=e=>busy(e.currentTarget,async()=>{
 const generation=++change,seed=Number($('seed').value)
 if(!Number.isInteger(seed)||seed<1||seed>4294967295)fail('Use a whole seed from 1 to 4294967295.')
 await database()
 const draft=prepareFrontier(seed,+$('size').value,'Rowan',+$('rowan').value,0,true,'encounters',true,+$('mira').value)
 while(!draft.stage.slice()){
   await new Promise(yes=>setTimeout(yes,0))
   if(generation!==change)return
 }
 await adopt(draft.finish(),generation)
})
let catalogue=[],offset=0
async function list(){
 const generation=change
 const end=Math.min(catalogue.length,offset+4)
 for(;offset<end;offset++){
   const id=catalogue[offset],button=document.createElement('button')
   button.className='wide'
   try{
     const view=await store.read(id)
     const w=view.world
     inspect(w)
     button.textContent=w.heroes[0].name+' & '+w.heroes[3].name+' · Seed '+w.seed+' · Tick '+w.tick+(view.source==='fallback'?' · Recovered':'')+' · '+id.slice(0,5)
     button.onclick=()=>busy(button,async()=>{
       if(!confirm('Resume this copy here? Other tabs hosting it will lose save access.'))return
       const gen=++change
       const latest=await store.read(id)
       inspect(latest.world)
       if(gen!==change)return
       if(latest.upgrade)await adopt(latest.world,gen)
       else await activate(gen,await store.takeover(id))
     })
   }catch{button.disabled=true;button.textContent='Unreadable copy · '+id.slice(0,5)+' · Use a backup'}
   if(generation!==change)return
   $('records').append(button)
 }
 $('more').hidden=offset>=catalogue.length
}
$('resume').onclick=e=>busy(e.currentTarget,async()=>{
 const generation=++change
 page('library')
 $('records').textContent='Checking this browser…'
 $('more').hidden=true
 const db=await database(),ids=await db.list(),current=await db.selected()
 if(change!==generation)return
 catalogue=ids.sort((a,b)=>Number(b===current)-Number(a===current))
 $('records').textContent=ids.length?'':'No shared worlds here yet.'
 offset=0
 await list()
})
$('more').onclick=e=>busy(e.currentTarget,list)
$('backup').onchange=e=>busy(e.currentTarget,async()=>{
 const file=$('backup').files[0]
 $('backup').value=''
 if(!file)return
 const gen=++change
 if(file.size>FILE_LIMIT)fail('That file is too large.')
 const world=await decode(await file.text())
 inspect(world)
 if(gen===change&&confirm('Host a separate copy at tick '+world.tick+'? You control '+world.heroes[0].name+'. Your friend controls '+world.heroes[3].name+'.'))await adopt(world,gen)
})

// Room owns time and validation. Only the host writes verified checkpoints.
function saved(){
 if(host)$('keep').textContent='Saved tick '+room.durable+(dirty?' · playing':'')
}
function warn(reason,retry=false){
 $('warning').hidden=false
 $('reason').textContent=reason
 $('retrySave').hidden=!retry
 $('quit').hidden=!retry||!room?.pause?.startsWith('Save paused')
}
async function checkpoint(){
 if(saving)return saving
 const session=writer,active=room
 saving=(async()=>{
   try{
     const r=await session.save(active.w)
     active.durable=r.tick
     dirty=active.w.tick!==r.tick
     if(active.pause?.startsWith('Save paused'))active.pause=''
     active.notice=''
     saved()
     $('warning').hidden=true
     return true
   }catch{
     active.pause='Save paused. Host can retry or export.'
     warn('Save failed. The world is paused. Retry here or export before leaving.',true)
     return false
   }finally{saving=null}
 })()
 return saving
}
$('retrySave').onclick=()=>checkpoint()
function step(){
 if(closing||!room)return
 try{
   if(room.step()){
     dirty=true
     saved()
     if(!saving&&room.w.tick-room.durable>=50)void checkpoint()
   }
   if(room.pause&&!room.pause.startsWith('Save paused'))warn('Simulation paused. Export a backup and reopen this room.')
 }catch{room.pause='Simulation paused. Export a backup.';warn(room.pause)}
}
$('export').onclick=async()=>{
 try{
   const raw=await encode(room.w),copy=await decode(raw)
   const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}))
   const a=document.createElement('a')
   a.href=url;a.download='Ash-Camp-'+copy.seed+'-'+copy.tick+'.wob.json';a.click()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
   $('connection').textContent='Backup requested · tick '+copy.tick
 }catch{warn('Cannot export this world. Keep the last verified save.',true)}
}
function unmount(){
 clearInterval(timer)
 port?.close();port=null
 $('play').replaceChildren()
 if(room)for(const seat of room.seats){seat.last=-Infinity;seat.held=null}
}
function disconnect(){
 const old=connection
 connection=null
 if(old){
   clearTimeout(old.deadline)
   old.pc.close()
 }
 online=false
 $('incoming').value=$('outgoing').value=$('secret').value=$('user').value=''
}
async function end(discard=false){
 if(closing)return
 closing=true
 if(room&&!discard){
   if(saving)await saving
   if(dirty&&!await checkpoint()){closing=false;return}
 }
 unmount();disconnect()
 room=writer=null;host=dirty=closing=false
 $('warning').hidden=true
 page('home')
}
$('end').onclick=()=>end()
$('quit').onclick=()=>{
 if(!host||saving||!room?.pause?.startsWith('Save paused'))return
 if(confirm('Leave without saving this journey? Unsaved progress will be lost. Cancel to export a backup first.'))void end(true)
}
$('inviteAgain').onclick=async()=>{
 if(closing||online&&!confirm('Disconnect Mira and make a fresh invite? Progress will be saved first.'))return
 closing=true
 if(saving)await saving
 if(dirty&&!await checkpoint()){closing=false;return}
 unmount()
 closing=false
 setup()
}
window.addEventListener('beforeunload',e=>{
 if(dirty){e.preventDefault();e.returnValue=''}
})
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&room&&dirty&&!closing)void checkpoint()
})
for(const back of document.querySelectorAll('.back'))back.onclick=()=>{
 change++
 if($('connect').hidden)page('home')
 else void end()
}

// Keep the UI in an opaque frame. A remote peer never chooses a local seat.
function mount(c){
 page('session')
 $('end').textContent=host?'Save & close':'Leave room'
 $('export').hidden=$('inviteAgain').hidden=!host
 $('connection').textContent=host?'Rowan · Hosting':'Mira · Joined'
 $('keep').textContent=host?'':'Host keeps the save'
 $('warning').hidden=true
 const pair=new MessageChannel(),frame=document.createElement('iframe')
 frame.title='World of Browser · Shared world'
 frame.sandbox='allow-scripts'
 port=pair.port1
 port.onmessage=({data})=>{
   if(connection!==c||!online||closing)return
   if(host)port.postMessage(exchange(room,0,data))
   else try{sendFrame(c.ch,data)}catch{lost(c)}
 }
 frame.onload=()=>{
   if(connection===c&&online){
     frame.contentWindow.postMessage('seat','*',[pair.port2])
     frame.focus()
   }
 }
 frame.srcdoc=clientHTML
 $('play').replaceChildren(frame)
 if(host){saved();timer=setInterval(step,100)}
}
function lost(c){
 if(connection!==c)return
 const wasLive=online
 disconnect()
 if(wasLive){
   if(host){
     room.seats[1].held=null
     room.seats[1].last=-Infinity
     $('connection').textContent='Friend left · Still hosting'
     if(!room.pause)warn('Choose New invite to bring your friend back. The world keeps running.')
     // The local player can continue even after the data channel closes.
     port.onmessage=({data})=>{if(room&&!closing)port.postMessage(exchange(room,0,data))}
   }else{
     unmount();page('home')
     error('Room disconnected. The host keeps the world. Ask for a new invite to join again.')
   }
 }else{
   setProgress('Connection did not open. Check both windows and try a fresh invite. A restricted network may need a TURN relay.')
   $('again').hidden=false
   $('make').hidden=true
   $('send').hidden=$('receive').hidden=true
 }
}
function attach(c,ch){
 if(c!==connection||ch.label!=='Ash Camp'||c.ch){ch.close();return}
 c.ch=ch
 ch.onopen=()=>{
   if(connection!==c||online)return
   online=true
   clearTimeout(c.deadline)
   $('incoming').value=$('outgoing').value=$('secret').value=$('user').value=''
   mount(c)
 }
 ch.onclose=ch.onerror=()=>lost(c)
 if(ch.readyState==='open')ch.onopen()
 let since=0,count=0
 const accept=receiver(host?2048:280000,m=>{
   if(connection!==c||!online)return
   if(!host)return port.postMessage(m)
   if(closing)return
   const now=performance.now()
   if(now-since>1000){since=now;count=0}
   if(++count>80)fail('Too many messages')
   sendFrame(ch,exchange(room,1,m))
 })
 ch.onmessage=e=>{try{accept(e.data)}catch{lost(c)}}
}
function explain(){
 const mode=$('route').value
 $('relay').hidden=mode!=='relay'
 $('explain').textContent=mode==='near'?'Stay on the same local network. No internet service is contacted.':
 mode==='away'?'Uses Cloudflare STUN to find a direct route. It sees your public address. Some networks need a relay.':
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
$('copy').onclick=async()=>{
 const box=$('outgoing')
 box.select()
 try{
   await navigator.clipboard.writeText(box.value)
   $('copy').textContent='Copied ✓'
 }catch{
   $('copy').textContent=document.execCommand('copy')?'Copied ✓':'Select the code and copy it manually'
 }
}
function timeout(c,ms){
 clearTimeout(c.deadline)
 c.deadline=setTimeout(()=>lost(c),ms)
}
async function begin(){
 version()
 const route=$('route').value
 const config=peerConfig(route,{urls:$('url').value.trim(),username:$('user').value,credential:$('secret').value})
 const c=connection={pc:new RTCPeerConnection(config),id:crypto.randomUUID(),route}
 const pc=c.pc
 $('network').disabled=true
 $('secret').value=$('user').value=''
 setProgress('Looking for a route…')
 pc.onconnectionstatechange=()=>{
   if(connection!==c)return
   if(['failed','closed'].includes(pc.connectionState))lost(c)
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
     c.id=invite.id
     pc.ondatachannel=e=>attach(c,e.channel)
     await pc.setRemoteDescription(invite.description)
   }
   const description=await gather(pc,host?await pc.createOffer():await pc.createAnswer())
   const code=await makeCode(buildID,route,c.id,description)
   if(connection!==c||online)return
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
   setProgress(host?'Keep this tab open until your friend replies.':'Keep this tab open. The game starts when the host connects.')
   timeout(c,300000)
 }catch(e){
   if(connection!==c)return
   setup()
   throw e
 }
}
async function finish(c){
 const answer=await readCode(buildID,c.route,'answer',$('incoming').value,c.id)
 if(c!==connection)return
 await c.pc.setRemoteDescription(answer.description)
 if(c!==connection||online)return
 $('incoming').value=''
 $('make').hidden=$('receive').hidden=$('send').hidden=true
 setProgress('Connecting… Both friends should keep this window open.')
 timeout(c,25000)
}
$('make').onclick=e=>busy(e.currentTarget,()=>connection?finish(connection):begin())
