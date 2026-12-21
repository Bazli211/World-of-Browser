// Run explicitly with Node 24. The offline build contains no network transport.
import {createServer} from 'node:http'
import {createServer as secureServer} from 'node:https'
import {randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createWorld,install,tick,switchHero,command,player} from '../src/engine.ts'
import {bundled,BASE,ensure} from '../src/regions.ts'
import {decode} from '../src/storage.ts'
const token=()=>randomBytes(32).toString('hex')
const protocol='wob-coop-1'
const content=BASE+'+'+bundled.id+'@'+bundled.version
const options=new Set(['power','guard','trial','fury','ward','contract','abandon','drink','buy','sell','forge','pact'])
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
function initial(){
  const w=createWorld(randomBytes(4).readUInt32LE(),'Rowan',0,0,token())
  install(w,bundled)
  switchHero(w,{name:'Mira',race:1,affinity:1},'auto')
  switchHero(w,{id:1},'auto')
  return w
}
export function room({file,cert,key}={}){
  ensure(!!cert===!!key)
  const w=file&&existsSync(file)?decode(readFileSync(file,'utf8')):initial()
  ensure(w.heroes.length===4&&player(w).id===1&&w.heroes[3].mode==='auto'&&w.regions.length===2&&
    JSON.stringify(w.regions[1].pack)===JSON.stringify(bundled),'Incompatible hosted world')
  const seats=[1,4].map(id=>({id,token:token(),last:0,action:{},pending:''}))
  const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
  const page=read('../index.html').replace('<script>',()=>'<script>'+read('./client.js')+'</script><script>')
  let saved=w.tick,failed=false
  function persist(){
    if(!file||saved===w.tick)return
    const raw=JSON.stringify(w)
    decode(raw)
    writeFileSync(file+'.tmp',raw,{mode:0o600})
    renameSync(file+'.tmp',file)
    saved=w.tick
  }
  function step(){
    const now=Date.now()
    if(failed||seats.every(s=>now-s.last>2500))return
    const actions=seats.map(s=>{
      const action=now-s.last<600?s.action:{}
      if(s.pending)command(w,w.heroes[s.id-1],s.pending)
      s.action={};s.pending=''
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
      if(!cert&&!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host||''))return reply(403)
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
      if(msg.protocol!==protocol||msg.content!==content)return reply(409)
      ensure(Object.keys(msg).every(k=>['protocol','content','action','command'].includes(k)))
      ensure(!Object.hasOwn(msg,'command')||options.has(msg.command))
      const action=input(msg.action)
      if(msg.command&&seat.pending)return reply(429)
      seat.last=Date.now();seat.action=action
      if(msg.command)seat.pending=msg.command
      const view=structuredClone(w)
      if(seat.id!==1){player(view).mode='auto';view.heroes[seat.id-1].mode='active'}
      reply(200,JSON.stringify(view))
    }catch{reply(400)}
  }
  const server=cert?secureServer({cert,key},handle):createServer(handle)
  server.requestTimeout=5000
  return {server,seats,step,persist}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const address=process.env.WOB_HOST||'127.0.0.1',port=Number(process.env.WOB_PORT||8787)
  const cert=process.env.WOB_CERT&&readFileSync(process.env.WOB_CERT)
  const key=process.env.WOB_KEY&&readFileSync(process.env.WOB_KEY)
  ensure(address==='127.0.0.1'||cert&&key,'A network host requires WOB_CERT and WOB_KEY.')
  const game=room({file:process.env.WOB_SAVE||'hosted.wob.json',cert,key})
  game.server.listen(port,address,()=>{
    for(const [i,s] of game.seats.entries())console.log(i?'Friend':'Host',(cert?'https':'http')+'://'+address+':'+port+'/#'+s.token)
    console.log('Private invitations. Stop with Ctrl+C to revoke both links.')
  })
  const timer=setInterval(game.step,100)
  function stop(){clearInterval(timer);game.server.close();game.persist()}
  process.once('SIGINT',stop);process.once('SIGTERM',stop)
}
