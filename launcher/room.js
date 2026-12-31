// Only the hosted edition includes this adapter. Invitations use the URL
// fragment so the initial page request contains neither ticket nor game key.
function version(){
 if(!window.WebSocket||!crypto?.subtle||!crypto.randomUUID)fail('Use a current browser at the private HTTPS game address.')
}
function setup(){
 disconnect()
 page('connect')
 $('network').hidden=false
 $('hostGate').hidden=!host
 $('receive').hidden=host
 $('send').hidden=$('again').hidden=true
 $('make').disabled=$('make').hidden=false
 $('exitSetup').textContent=host?'← Keep saved world and leave':'← Home'
 $('heading').textContent=host?'Invite a friend':'Join a friend'
 $('role').textContent=host?'You play Rowan. Your friend only needs the link. Never share your host pass.':'You play Mira. Join only if you trust the host.'
 $('make').textContent=host?'Create private link':'Join as Mira'
 $('copy').textContent='Copy private link'
 setProgress('')
}
$('again').onclick=setup
function linkReport(c,why){
 setProgress(({
   4001:'Check your host pass.',
   4002:'The invite is invalid, taken or expired. Ask for a new link.',
   4003:'The room service is busy. Try again later.',
   4004:'The game versions differ. Reload both tabs and try a fresh link.',
   4005:'The other player left.',
   4006:'This invitation expired. Create a new one.'
 })[why]||'Room unavailable. Check your connection and try again.')
}
const encodeKey=bytes=>btoa(String.fromCharCode(...bytes)).slice(0,43).replaceAll('+','-').replaceAll('/','_')
function ticket(raw){
 const u=new URL(raw)
 const m=/^#play=([0-9a-f-]{36})\.([\w-]{43})$/.exec(u.hash)
 if(u.origin!==location.origin||u.pathname!=='/'||u.username||u.password||u.search||!m)throw Error()
 const bytes=Uint8Array.from(atob(m[2].replaceAll('-','+').replaceAll('_','/')+'='),v=>v.charCodeAt(0))
 if(bytes.length!==32||encodeKey(bytes)!==m[2])throw Error()
 return {id:m[1],bytes}
}
// Both directions stay in order even when asynchronous Web Crypto finishes
// out of order. Each invitation has a fresh key and each packet a fresh IV.
function pipe(c,socket,key,roomID){
 const role=host?0:1
 let tx=Promise.resolve(),rx=Promise.resolve(),sent=0,received=0,out=0,inside=0
 function meta(iv,seat,n){
   return {name:'AES-GCM',iv,additionalData:utf.encode([buildID,roomID,seat,n].join('/'))}
 }
 function watch(){
   clearTimeout(c.silence)
   c.silence=setTimeout(()=>lost(c),30000)
 }
 const ch={
   readyState:'open',label:'Ash Camp',close:()=>socket.close(),
   get bufferedAmount(){return socket.bufferedAmount},
   send(piece){
     if(++out>100)fail('Room busy')
     tx=tx.then(async()=>{
       if(c!==connection)return
       const iv=crypto.getRandomValues(new Uint8Array(12))
       const data=await crypto.subtle.encrypt(meta(iv,role,sent++),key,utf.encode(JSON.stringify(piece)))
       if(connection!==c)return
       if(socket.bufferedAmount>524288)fail('Room busy')
       const packet=new Uint8Array(12+data.byteLength)
       packet.set(iv);packet.set(new Uint8Array(data),12)
       socket.send(packet)
       out--
     }).catch(()=>lost(c))
   }
 }
 socket.onmessage=({data})=>{
   if(connection!==c)return
   if(!(data instanceof ArrayBuffer)||data.byteLength>25000||++inside>100)return lost(c)
   rx=rx.then(async()=>{
     if(c!==connection)return
     const bytes=await crypto.subtle.decrypt(meta(data.slice(0,12),1-role,received++),key,data.slice(12))
     if(c!==connection)return
     inside--
     watch()
     ch.onmessage({data:JSON.parse(new TextDecoder().decode(bytes))})
   }).catch(()=>lost(c))
 }
 watch()
 attach(c,ch)
}
$('make').onclick=e=>busy(e.currentTarget,async()=>{
 version()
 let bytes,id,pass
 if(host){
   pass=$('secret').value
   if(!pass)fail('Enter the host pass for this service.')
   bytes=crypto.getRandomValues(new Uint8Array(32))
 }else{
   try{({id,bytes}=ticket($('incoming').value.trim()))}
   catch{fail('Paste the complete private link for this site.')}
 }
 const c=connection={pc:{close(){}}}
 clearCodes()
 $('network').hidden=$('make').hidden=true
 setProgress('Opening the room…')
 try{
   const key=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt'])
   if(connection!==c)return
   const url=new URL('/pair',location.origin)
   url.protocol=location.protocol==='https:'?'wss:':'ws:'
   const socket=c.pc=new WebSocket(url)
   socket.binaryType='arraybuffer'
   c.deadline=setTimeout(()=>lost(c),15000)
   socket.onopen=()=>{
     if(c!==connection)return
     socket.send(JSON.stringify({build:buildID,...(host?{pass}:{id})}))
     pass=null
   }
   socket.onclose=event=>lost(c,event.code)
   socket.onerror=()=>lost(c)
   socket.onmessage=({data})=>{
     if(c!==connection)return
     if(host&&!id&&typeof data==='string'&&/^[0-9a-f-]{36}$/.test(data)){
       id=data
       $('outgoing').value=location.origin+'/#play='+id+'.'+encodeKey(bytes)
       $('send').hidden=$('again').hidden=false
       setProgress('Waiting for Mira. Send the link once, then keep this tab open.')
       clearTimeout(c.deadline)
       c.deadline=setTimeout(()=>lost(c,4006),300000)
     }else if(id&&data==='PLAY')pipe(c,socket,key,id)
     else lost(c)
   }
 }catch{lost(c)}
})
function arrive(){
 if(!location.hash.startsWith('#play='))return
 const url=location.href
 history.replaceState(null,'','/')
 if(room||connection||closing)return
 change++
 setup()
 $('incoming').value=url
}
window.addEventListener('hashchange',arrive)
arrive()
