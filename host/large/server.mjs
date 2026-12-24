import http from 'node:http'
import https from 'node:https'
import {gzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {isIPv4} from 'node:net'
import {allowedLanRequest,selectLan} from '../lan.mjs'
import {requireThat} from './schema.mjs'
import {Room} from './room.mjs'
import {frontier} from './world.mjs'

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
export function serve(room,{lan,address='127.0.0.1',tls,html='World of Browser · host preview'}={}){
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

async function main(){
  const args=process.argv.slice(2),env=process.env
  requireThat(!args.length||args.length===2&&args[0]==='--lan-test'&&!!args[1],400,'Use --lan-test <private IPv4>')
  const lan=args.length?selectLan(args[1]):null
  requireThat(!lan||!env.WOB_CERT&&!env.WOB_KEY)
  const tls=env.WOB_CERT||env.WOB_KEY?{cert:readFileSync(env.WOB_CERT),key:readFileSync(env.WOB_KEY)}:null
  const address=lan?.address||env.WOB_HOST||'127.0.0.1',port=Number(env.WOB_PORT||8787)
  requireThat(Number.isInteger(port)&&port>0&&port<=65535)
  requireThat(process.stdout.isTTY,400,'Run in a private terminal for invitation links.')
  const room=new Room(frontier())
  const server=serve(room,{address,tls,lan})
  server.listen(port,address,()=>{
    if(lan)console.warn('Plain HTTP exposes play and invitations. Authorized, trusted private test network only.')
    const origin=(tls?'https://':'http://')+address+':'+port
    console.log('Private room · Ctrl+C to stop. Keep the links private.')
    room.seats.forEach((s,i)=>process.stdout.write((i?'Friend':'Host')+'  '+origin+'/#'+s.token+'\n'))
    setInterval(()=>room.step(),100)
  })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  main().catch(e=>{console.error(e.message);process.exitCode=1})
