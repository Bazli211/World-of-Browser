// One small private play group per deployment. No world, character data,
// invitation, or pass goes into durable storage. The alarm only holds a time.
import {timingSafeEqual} from 'node:crypto'
const bytes=new TextEncoder()
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
function mayHost(pass,attempt){
 if(typeof pass!=='string'||pass.length<24||pass.length>128||typeof attempt!=='string')return false
 const a=bytes.encode(pass),b=bytes.encode(attempt)
 return a.length===b.length&&timingSafeEqual(a,b)
}
const open=s=>s.readyState===1
function close(s,code){
 try{s.close(code)}catch{}
}
export class Rooms {
 constructor(ctx,env){
   this.ctx=ctx
   this.pass=env.ROOM_PASS
 }
 sockets(){
   return this.ctx.getWebSockets().filter(open)
 }
 async fetch(request){
   if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response(null,{status:426})
   if(this.sockets().length>=24)return new Response(null,{status:503})
   const [client,socket]=Object.values(new WebSocketPair())
   this.ctx.acceptWebSocket(socket)
   socket.serializeAttachment({state:'new',expires:Date.now()+10000})
   // Alarms survive hibernation. Ensure the newly opened seat has a sweep.
   const alarm=await this.ctx.storage.getAlarm()
   const soon=Date.now()+10000
   if(!alarm||alarm>soon)await this.ctx.storage.setAlarm(soon)
   return new Response(null,{status:101,webSocket:client})
 }
 partner(ws,a){
   if(a?.state!=='playing')return
   return this.sockets().find(s=>{
     if(s===ws)return false
     const b=s.deserializeAttachment()
     return b?.state==='playing'&&b.id===a.id&&b.host!==a.host
   })
 }
 end(ws,code){
   const peer=this.partner(ws,ws.deserializeAttachment())
   close(ws,code)
   if(peer)close(peer,4005)
 }
 webSocketClose(ws){this.end(ws,4005)}
 webSocketError(ws){this.end(ws,4005)}
 async alarm(){
   const now=Date.now()
   let next=Infinity
   for(const ws of this.sockets()){
     const a=ws.deserializeAttachment()
     if(a.expires<=now)this.end(ws,4006)
     else next=Math.min(next,a.expires)
   }
   if(Number.isFinite(next))await this.ctx.storage.setAlarm(next)
 }
 webSocketMessage(ws,message){
   if(!open(ws))return
   const a=ws.deserializeAttachment(),now=Date.now()
   if(a.expires<=now)return this.end(ws,4006)
   if(a.state==='new'){
     let hello
     try{
       if(typeof message!=='string'||message.length>512)throw Error()
       hello=JSON.parse(message)
       if(!/^[a-f0-9]{16}$/.test(hello?.build)||typeof hello.build!=='string'||Object.keys(hello).length!==2)throw Error()
     }catch{return close(ws,4002)}
     const {id,pass,build}=hello
     if(pass!==undefined){
       if(!mayHost(this.pass,pass))return close(ws,4001)
       if(this.sockets().filter(s=>s.deserializeAttachment()?.host).length>=8)return close(ws,4003)
       const token=crypto.randomUUID()
       ws.serializeAttachment({state:'waiting',host:true,build,id:token,expires:now+300000})
       ws.send(token)
       return
     }
     if(typeof id!=='string'||!idPattern.test(id))return close(ws,4002)
     const host=this.sockets().find(s=>{
       const b=s.deserializeAttachment()
       return b?.state==='waiting'&&b.id===id&&now<b.expires
     })
     if(!host)return close(ws,4002)
     if(host.deserializeAttachment().build!==build)return close(ws,4004)
     // Consume the ticket before notifying either seat. No async gap.
     const session={state:'playing',id,expires:now+90000,window:now,count:0,bytes:0}
     host.serializeAttachment({...session,host:true})
     ws.serializeAttachment({...session,host:false})
     try{host.send('PLAY');ws.send('PLAY')}catch{this.end(ws,4005)}
     return
   }
   if(a.state!=='playing'||!(message instanceof ArrayBuffer)||message.byteLength<29||message.byteLength>25000)
     return this.end(ws,4002)
   if(now-a.window>=1000){a.window=now;a.count=a.bytes=0}
   a.bytes+=message.byteLength
   if(++a.count>180||a.bytes>1048576)return this.end(ws,4003)
   const peer=this.partner(ws,a)
   if(!peer||peer.deserializeAttachment().expires<=now)return this.end(ws,4005)
   a.expires=now+90000
   ws.serializeAttachment(a)
   try{peer.send(message)}catch{this.end(ws,4005)}
 }
}
export function serve(request,env,html){
 const u=new URL(request.url),local=['localhost','127.0.0.1','[::1]'].includes(u.hostname)
 if(request.method!=='GET'||u.search||(u.protocol!=='https:'&&!local))return new Response(null,{status:403})
 if(!env.ROOM_PASS||env.ROOM_PASS.length<24||env.ROOM_PASS.length>128)return new Response('The private room service needs a host pass.',{status:503})
 if(u.pathname==='/pair'){
   if(request.headers.get('Origin')!==u.origin||request.headers.get('Upgrade')?.toLowerCase()!=='websocket')
     return new Response(null,{status:403})
   return env.ROOMS.getByName('private-friends-v1').fetch(request)
 }
 if(u.pathname!=='/')return new Response(null,{status:404})
 const origin=u.origin.replace(/^http/,'ws')
 if(!/^wss?:\/\/[a-zA-Z0-9.\-:\[\]]+$/.test(origin))return new Response(null,{status:403})
 return new Response(html.replace('ROOM_ENDPOINT',origin),{headers:{
   'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
   'Content-Security-Policy':"frame-ancestors 'none'; connect-src "+origin,
   'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
   'Permissions-Policy':'camera=(), microphone=(), geolocation=()'
 }})
}
