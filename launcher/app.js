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
$('build').textContent='Link · '+buildID.slice(0,7)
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
// A point walk is valid only while its movement sample still exists.
function retireMotion(seat){
 seat.last=-Infinity
 seat.held=null
 modules.walk.resetWalk(seat)
}
function unmount(){
 clearInterval(timer)
 port?.close();port=null
 $('play').replaceChildren()
 if(room)for(const seat of room.seats)retireMotion(seat)
}
function clearCodes(){
 for(const id of ['incoming','outgoing','secret','user'])if($(id))$(id).value=''
}
function disconnect(){
 const old=connection
 connection=null
 if(old){
   clearTimeout(old.deadline)
   clearTimeout(old.silence)
   old.pc.close()
 }
 online=false
 clearCodes()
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
 if(document.hidden&&connection&&!online)connection.hidden=true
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
 const labels={
   READ:'The map message could not be assembled.',WORLD:'The world update was rejected.',
   DRAW:'The view could not be drawn. Try the saved file in another current browser.',
   LIVE:'View ready. Check that the tick increases.',
   PAUSE:'The host has paused the simulation.',DENIED:'Seat refused. Get a new invite.',WAIT:'The reply timed out.',
   PART:'Receiving a multi-part map…'
 }
 const note=s=>{$('probeLine').textContent=s}
 note('OPEN · Starting the game panel…')
 const pair=new MessageChannel(),frame=document.createElement('iframe')
 frame.title='World of Browser · Shared world'
 frame.sandbox='allow-scripts'
 let stageStarted=false
 port=pair.port1
 port.onmessage=({data})=>{
   if(connection!==c||!online||closing)return
   if(Object.hasOwn(labels,data?.screenCheck)){
     if(!host||!['LIVE','PART'].includes(data.screenCheck))note(data.screenCheck+' · '+labels[data.screenCheck])
     return
   }
   if(!host&&!stageStarted){
     if(data.body?.join!==undefined)note('JOIN · Waiting for the seat reply…')
     else{stageStarted=true;note('MAP · Waiting for the first map…')}
   }
   if(host)port.postMessage(exchange(room,0,data))
   else try{sendFrame(c.ch,data)}catch{lost(c)}
 }
 frame.onload=()=>{
   if(connection===c&&online){
     note(host?'HOST · Waiting for Mira to request a seat…':'PANEL · Waiting for the game panel to start…')
     frame.contentWindow.postMessage('seat','*',[pair.port2])
     frame.focus()
   }
 }
 frame.srcdoc=clientHTML
 $('play').replaceChildren(frame)
 if(host){saved();timer=setInterval(step,100)}
}
function lost(c,why='CHANNEL'){
 if(connection!==c)return
 const wasLive=online
 clearTimeout(c.silence)
 if(!wasLive)linkReport(c,why)
 disconnect()
 if(wasLive){
   if(host){
     retireMotion(room.seats[1])
     $('connection').textContent='Friend left · Still hosting'
     if(!room.pause)warn('Choose New invite to bring your friend back. The world keeps running.')
     // The local player can continue even after the data channel closes.
     $('probeLine').textContent='LEFT · Mira disconnected.'
     port.onmessage=({data})=>{if(room&&!closing&&!data?.screenCheck)port.postMessage(exchange(room,0,data))}
   }else{
     unmount();page('home')
     error('Room disconnected. The host keeps the world. Ask for a new invite to join again.')
   }
 }else{
   $('network').hidden=true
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
   clearCodes()
   mount(c)
 }
 ch.onclose=ch.onerror=()=>lost(c)
 let since=0,count=0
 const accept=receiver(host?2048:280000,m=>{
   if(connection!==c||!online)return
   if(!host)return port.postMessage(m)
   if(closing)return
   const now=performance.now()
   if(now-since>1000){since=now;count=0}
   if(++count>80)fail('Too many messages')
   const answer=exchange(room,1,m)
   sendFrame(ch,answer)
   const label=answer.status!==200?'DENIED · Request declined.':m.body.join!==undefined?'SEAT · Seat sent, waiting for map request.':
     m.body.rev>0?'ACK · Mira acknowledged a world update.':'SENT · Map sent, awaiting confirmation.'
   if($('probeLine').textContent!==label)$('probeLine').textContent=label
 })
 ch.onmessage=e=>{try{accept(e.data)}catch{lost(c)}}
 if(ch.readyState==='open')ch.onopen()
}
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
