// Run explicitly with Node 24. The offline build contains no network transport.
import {gzipSync} from 'node:zlib'
import {createServer} from 'node:http'
import {createServer as secureServer} from 'node:https'
import {randomBytes} from 'node:crypto'
import {copyFileSync,constants,readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createWorld,install,tick,switchHero,command,player} from '../src/engine.ts'
import {bundled,BASE,ensure} from '../src/regions.ts'
import {decode} from '../src/storage.ts'
import {selectLan,allowedLanRequest} from './lan.mjs'
import {quote} from '../src/reinforcement.ts'
const token=()=>randomBytes(32).toString('hex')
const protocol='wob-coop-2'
const content=BASE+'+'+bundled.id+'@'+bundled.version+'+world@4'
const options=new Set(['power','guard','trial','fury','ward','contract','abandon','drink','buy','sell','pact'])
const skillCommand=/^(?:cast:[0-2]|learn:wob[.]base:[a-z][a-z0-9-]{0,23}|slot:[0-3]:(?:wob[.]base:[a-z][a-z0-9-]{0,23})?)$/
const fields=new Set(['attack','burst','dx','dy','prey','goal','travel'])
const coordinate=n=>Number.isInteger(n)&&n>=0&&n<80
function input(value){
  ensure(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>fields.has(k)))
  const {dx=0,dy=0,goal,prey,travel,attack=false,burst=false}=value
  ensure([dx,dy].every(Number.isInteger)&&Math.abs(dx)+Math.abs(dy)<=1)
  ensure(typeof attack==='boolean'&&typeof burst==='boolean')
  ensure(prey===undefined||coordinate(prey))
  ensure(travel===undefined||[bundled.link.from,bundled.region.id].includes(travel))
  ensure(goal===undefined||goal&&Object.keys(goal).length===2&&coordinate(goal.x)&&coordinate(goal.y))
  ensure([dx||dy,goal,travel,prey!==undefined].filter(Boolean).length<=1)
  return {dx,dy,goal,prey,travel,attack,burst}
}
// The current client sends one numbered command until it is acknowledged.
// Existing v1 clients have no sequence numbers. Preserve their button presses in FIFO order.
function accept(seat,msg){
  const legacy=msg.protocol==='wob-coop-1'
  ensure(Object.keys(msg).every(k=>['protocol','content','action','command','seq'].includes(k)))
  const action=input(msg.action)
  const hasCommand=Object.hasOwn(msg,'command')
  if(hasCommand)ensure(options.has(msg.command)||!legacy&&typeof msg.command==='string'&&(['attack','burst'].includes(msg.command)||skillCommand.test(msg.command)||/^forge:[0-2]$/.test(msg.command)))
  if(legacy){
    ensure(!Object.hasOwn(msg,'seq'))
    if(hasCommand||action.attack||action.burst){
      if(seat.queue.length>=32)return 429
      seat.queue.push({command:msg.command,attack:action.attack,burst:action.burst})
      action.attack=false;action.burst=false
    }
  }else{
    ensure(!action.burst&&hasCommand===Object.hasOwn(msg,'seq'))
    if(hasCommand){
      ensure(Number.isSafeInteger(msg.seq)&&msg.seq>0)
      if(msg.seq>seat.ack+1)return 409
      if(msg.seq>seat.ack){
        const pending=seat.queue.find(v=>v.seq===msg.seq)
        if(pending&&pending.command!==msg.command)return 409
        if(!pending){
          if(seat.queue.length>=32)return 429
          const order={seq:msg.seq,command:msg.command}
          if(msg.command.startsWith('forge:'))order.preview=seat.preview===msg.command
          seat.queue.push(order)
        }
      }
    }
  }
  seat.last=Date.now()
  seat.action=action
  return 200
}
function initial(){
  const w=createWorld(randomBytes(4).readUInt32LE(),'Rowan',0,0,token())
  install(w,bundled)
  switchHero(w,{name:'Mira',race:1,affinity:1},'auto')
  switchHero(w,{id:1},'auto')
  return w
}
// Negotiate before accepting a command. A failed negotiation must never consume it.
function encoding(header=''){
  const weights=new Map()
  for(const part of header.split(',')){
    const m=/^\s*(gzip|identity|\*)\s*(?:;\s*q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?\s*$/i.exec(part)
    if(m)weights.set(m[1].toLowerCase(),Number(m[2]??1))
  }
  const gzip=weights.get('gzip')??weights.get('*')??0
  const raw=weights.get('identity')??(weights.get('*')===0?0:1)
  if(gzip>0&&(!weights.has('identity')||gzip>=raw))return 'gzip'
  return raw?'identity':''
}
export function room({file,cert,key,lanTest}={}){
  ensure(!!cert===!!key&&!(lanTest&&cert),'LAN test mode and TLS are separate options.')
  const prior=file&&existsSync(file)?readFileSync(file,'utf8'):undefined
  const w=prior===undefined?initial():decode(prior)
  const original=prior===undefined?null:JSON.parse(prior)
  let backup=original&&file&&(original.v<3?file+'.pre-v3':
    original.civ.v!==w.civ.v?file+'.pre-civ'+w.civ.v:original.v!==w.v?file+'.pre-v4':null)
  ensure(w.heroes.length>=4&&w.heroes.length<=6&&w.heroes[3].owned&&w.heroes.slice(4).every(h=>!h.owned)&&
    !w.civ.crises.some(q=>q.id===4)&&player(w).id===1&&w.heroes[3].mode==='auto'&&w.regions.length===2&&w.addons.length===0&&
    JSON.stringify(w.regions[1].pack)===JSON.stringify(bundled),'Incompatible hosted world')
  const seats=[1,4].map(id=>({id,token:token(),last:0,action:{},queue:[],ack:0}))
  const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
  const page=read('../index.html').replace('<script>',()=>'<script>'+read('./client.js')+'</script><script>')
  let saved=w.tick,failed=false
  function persist(){
    if(!file||saved===w.tick)return
    const raw=JSON.stringify(w)
    decode(raw)
    // Recheck both originals on every retry, including a failed temp write.
    if(backup){
      ensure(readFileSync(file,'utf8')===prior,'Room changed during migration. Restart the host.')
      if(!existsSync(backup))copyFileSync(file,backup,constants.COPYFILE_EXCL)
      ensure(readFileSync(backup,'utf8')===prior,'Conflicting migration backup. Preserve both files and check '+backup)
    }
    writeFileSync(file+'.tmp',raw,{mode:0o600,flush:true})
    if(backup)ensure(readFileSync(file+'.tmp','utf8')===raw,'Interrupted migration')
    renameSync(file+'.tmp',file)
    backup=null
    saved=w.tick
  }
  function step(){
    const now=Date.now()
    if(failed||seats.every(s=>now-s.last>2500))return
    const actions=seats.map(s=>{
      const action=now-s.last<600?{...s.action}:{}
      s.action={}
      const next=s.queue.shift()
      if(next){
        if(next.attack||next.command==='attack')action.attack=true
        if(next.burst||next.command==='burst')action.burst=true
        if(next.command?.startsWith('cast:'))action.slot=Number(next.command[5])
        else if(next.preview!==false&&next.command&&!['attack','burst'].includes(next.command))command(w,w.heroes[s.id-1],next.command)
        if(next.seq)s.ack=next.seq
      }
      return action
    })
    tick(w,actions[0],new Map([[4,actions[1]]]))
    if(w.tick%50===0){
      try{persist()}catch{failed=true;console.error('Hosting paused. Check the server save path.')}
    }
  }
  async function handle(req,res){
    const reply=(code,text='',type='application/json')=>{
      res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'})
      res.end(text)
    }
    try{
      if(lanTest){
        if(!allowedLanRequest(req,lanTest))return reply(403)
      }else if(!cert&&(req.socket.localAddress!=='127.0.0.1'||
               !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host||'')))return reply(403)
      if(req.method==='GET'&&req.url==='/')return reply(200,page,'text/html')
      if(req.method!=='POST'||req.url!=='/sync')return reply(404)
      if(req.headers.origin!==(cert?'https://':'http://')+req.headers.host)return reply(403)
      const seat=seats.find(s=>req.headers.authorization==='Bearer '+s.token)
      if(!seat)return reply(401)
      if(failed)return reply(503)
      if(req.headers['content-type']!=='application/json'||!Number.isInteger(Number(req.headers['content-length']))||Number(req.headers['content-length'])>1024)return reply(413)
      let raw=''
      for await(const chunk of req){raw+=chunk;if(raw.length>1024)return reply(413)}
      const msg=JSON.parse(raw)
      if(![protocol,'wob-coop-1'].includes(msg.protocol)||msg.content!==content)return reply(409)
      const format=encoding(req.headers['accept-encoding'])
      res.setHeader('Vary','Accept-Encoding')
      if(!format)return reply(406)
      const code=accept(seat,msg)
      if(code!==200)return reply(code)
      res.setHeader('X-Wob-Ack',String(seat.ack))
      const offer=quote(w,w.heroes[seat.id-1])
      seat.preview=offer.reason?null:'forge:'+offer.rank
      const view=structuredClone(w)
      if(seat.id!==1){player(view).mode='auto';view.heroes[seat.id-1].mode='active'}
      const snapshot=JSON.stringify(view)
      if(format==='gzip'){
        const body=gzipSync(snapshot,{level:1})
        res.setHeader('Content-Encoding','gzip')
        return reply(200,body)
      }
      reply(200,snapshot)
    }catch{reply(400)}
  }
  const server=cert?secureServer({cert,key},handle):createServer(handle)
  server.requestTimeout=5000
  return {server,seats,step,persist}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2)
  ensure(!args.length||args[0]==='--lan-test'&&args.length<=2,'Usage: node host/server.mjs [--lan-test [private IPv4]]')
  let lanTest
  if(args[0]==='--lan-test'){
    try{lanTest=selectLan(args[1]||process.env.WOB_HOST)}catch(err){
      console.error(err.message);process.exit(1)
    }
  }
  const address=lanTest?.address||process.env.WOB_HOST||'127.0.0.1',port=Number(process.env.WOB_PORT||8787)
  ensure(Number.isInteger(port)&&port>=0&&port<=65535,'Invalid WOB_PORT.')
  ensure(!lanTest||!process.env.WOB_CERT&&!process.env.WOB_KEY,'Do not combine LAN test mode with TLS settings.')
  const cert=process.env.WOB_CERT&&readFileSync(process.env.WOB_CERT)
  const key=process.env.WOB_KEY&&readFileSync(process.env.WOB_KEY)
  ensure(address==='127.0.0.1'||cert&&key||lanTest,'A network host requires WOB_CERT and WOB_KEY, or explicit --lan-test.')
  const game=room({file:process.env.WOB_SAVE||'hosted.wob.json',cert,key,lanTest})
  game.server.listen(port,address,()=>{
    if(lanTest){
      console.log('LAN TEST MODE: unencrypted HTTP. Only use on trusted, authorized private LANs.')
      console.log('Interface: '+lanTest.name+' ('+lanTest.address+')')
    }
    const actualPort=game.server.address().port
    for(const [i,s] of game.seats.entries())console.log(i?'Friend':'Host',(cert?'https':'http')+'://'+address+':'+actualPort+'/#'+s.token)
    console.log('Private invitations. Stop with Ctrl+C to revoke both links.')
  })
  const timer=setInterval(game.step,100)
  function stop(){clearInterval(timer);game.server.close();game.persist()}
  process.once('SIGINT',stop);process.once('SIGTERM',stop)
}
