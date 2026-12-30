import {entry} from './entry.mjs'
import http from 'node:http'
import https from 'node:https'
import {gzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {isIPv4} from 'node:net'
import {allowedLanRequest,selectLan} from '../lan.mjs'
import {requireThat} from './schema.mjs'
import {openVault} from './vault.mjs'
import {createInterface} from 'node:readline'
import {once} from 'node:events'

function accepts(value=''){
  const q={}
  for(const part of value.toLowerCase().split(',')){
    const [name,param]=part.trim().split(/\s*;\s*/)
    q[name]=param===undefined?1:Number(param.replace(/^q=/,''))
  }
  if((q.gzip??q['*'])>0)return true
  requireThat((q.identity??(q['*']===0?0:1))>0,406,'Use gzip or identity')
  return false
}
export function serve(room,{lan,address='127.0.0.1',tls,html=entry(room.protocol)}={}){
  requireThat(isIPv4(address)&&(lan?.address===address||tls||address==='127.0.0.1'))
  const server=tls?https.createServer(tls):http.createServer()
  server.requestTimeout=5000
  server.on('request',async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'")
    res.setTimeout(5000,()=>res.destroy())
    try{
      const host=address+':'+req.socket.localPort
      requireThat(req.url==='/'||req.url==='/sync',404)
      requireThat(lan?allowedLanRequest(req,lan):req.headers.host===host&&req.socket.localAddress===address&&
        (tls||req.socket.remoteAddress===address),403)
      const zip=accepts(req.headers['accept-encoding'])
      let raw
      if(req.method==='GET'&&req.url==='/'){
        res.setHeader('Content-Type','text/html; charset=utf-8')
        raw=Buffer.from(html)
      }else{
        requireThat(req.method==='POST'&&req.url==='/sync',405)
        requireThat(req.headers.origin===(tls?'https://':'http://')+host,403)
        requireThat(req.headers['content-type']==='application/json'&&!req.headers['content-encoding'],415)
        const s=room.seats.find(s=>req.headers.authorization==='Bearer '+s.token)
        requireThat(s,403,'Expired invitation. Ask the host for a fresh link.')
        const n=Number(req.headers['content-length'])
        requireThat(n>0&&n<=1024&&!req.headers['transfer-encoding'],413)
        const chunks=[]
        for await(const b of req)chunks.push(b)
        let body
        try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)))}catch{requireThat(false)}
        requireThat(body&&typeof body==='object'&&!Array.isArray(body))
        raw=Buffer.from(JSON.stringify(room.exchange(s,body)))
        res.setHeader('Content-Type','application/json')
      }
      const data=zip?gzipSync(raw,{level:1}):raw
      requireThat(raw.length<=262144&&data.length<=65536,503,'Resynchronize')
      if(zip)res.setHeader('Content-Encoding','gzip')
      res.setHeader('Content-Length',data.length)
      res.end(data)
    }catch(e){
      res.writeHead(e.status||503,{'Content-Type':'text/plain'})
      res.end(e.status?e.message:'Synchronizing, please retry.')
    }
  })
  return server
}

export async function main(create,folder='.wob-large',standard=false,strict=false,pair){
  const args=process.argv.slice(2),env=process.env
  requireThat(!args.length||args.length===2&&args[0]==='--lan-test'&&!!args[1],400,'Use --lan-test <private IPv4>')
  const lan=args.length?selectLan(args[1]):null
  requireThat(!lan||!env.WOB_CERT&&!env.WOB_KEY)
  const tls=env.WOB_CERT||env.WOB_KEY?{cert:readFileSync(env.WOB_CERT),key:readFileSync(env.WOB_KEY)}:null
  const address=lan?.address||env.WOB_HOST||'127.0.0.1',port=Number(env.WOB_PORT||8787)
  requireThat(Number.isInteger(port)&&port>0&&port<=65535)
  requireThat(process.stdout.isTTY,400,'Run in a private terminal for invitation links.')
  async function approve(seats){
    const cli=createInterface({input:process.stdin,output:process.stdout})
    try{
      for(const [i,s] of seats.entries())console.log(i?'Guest':'Host',s.id,s.name,'level',s.level)
      return await new Promise(resolve=>{
        cli.once('close',()=>resolve(false))
        cli.question('Allow these seats to control this copy? Type YES to continue. ',v=>resolve(v==='YES'))
      })
    }finally{cli.close()}
  }
  const vault=await openVault(env.WOB_ROOM||folder,{create,restore:env.WOB_RESTORE,standard,approve,strict,pair})
  const {room}=vault
  if(strict)console.log('Runescript · Host / Guest',room.seats.map(s=>room.w.heroes[s.id-1].soul.id).join(' / '))
  const server=serve(room,{address,tls,lan})
  server.listen(port,address,()=>{
    if(lan)console.warn('Plain HTTP exposes play and invitations. Authorized, trusted private test network only.')
    const origin=(tls?'https://':'http://')+address+':'+port
    if(standard){
      console.log('Host and Friend · '+room.seats.map(s=>room.w.heroes[s.id-1].name).join(' / ')+'. The host saves this world. Time runs in menus.')
      if(address==='127.0.0.1')console.log('These links only work on this computer. Open separate tabs to test both seats.')
      console.log('Share only the Friend link privately. Guests need a browser. Restarting creates new links.')
    }
    console.log('Private room · Ctrl+C to stop. Keep the links private.')
    room.seats.forEach((s,i)=>process.stdout.write((i?'Friend':'Host')+'  '+origin+'/#'+s.token+'\n'))
    console.log(room.notice||'Ready at tick '+room.durable,'· commands: save, retry, export, stop')
    const cli=createInterface({input:process.stdin,output:process.stdout})
    let stopping=false,closing=false
    const timer=setInterval(()=>{
      try{vault.step()}catch{room.pause='Simulation paused. Host can export.'}
    },100)
    async function stop(){
      if(stopping)return
      stopping=true
      closing=true
      clearInterval(timer)
      room.pause='Closing room'
      server.close()
      server.closeAllConnections()
      if(!await vault.save()){
        console.error('Save failed. Retry or export before stopping. Type discard to exit without saving.')
        stopping=false
        return
      }
      cli.close()
      await vault.close(false)
      console.log('Saved tick',room.durable)
    }
    for(const signal of ['SIGTERM','SIGINT'])process.on(signal,stop)
    cli.on('SIGINT',stop)
    cli.on('line',async line=>{
      if(stopping)return
      try{
        if(line==='stop')return stop()
        if(line==='discard'&&closing){
          cli.close()
          await vault.close(false)
        }
        if(line==='retry'||line==='save'){
          if(line==='retry'&&room.pause?.startsWith('Terrain')){room.pause='';room.retries=0}
          console.log(await vault.save()?'Saved tick '+room.durable:'Save failed · retry or export')
        }
        if(line==='export'){
          const file='basin-'+Date.now()+'.wob.json'
          await vault.exportTo(file)
          console.log('Portable backup',file)
        }
      }catch(e){console.error(e.message)}
    })
  })
  try{await once(server,'listening')}catch(e){await vault.close(false);throw e}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  main().catch(e=>{console.error(e.message);process.exitCode=1})
