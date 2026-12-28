// Real paired HTTP requests. Body counts exclude headers. Throughput at 10 Hz
// and unpaced loopback throughput are intentionally different measurements.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {request} from 'node:http'
import {gunzipSync,gzipSync} from 'node:zlib'
import {cpus} from 'node:os'
import {writeFileSync,readFileSync} from 'node:fs'
import {monitorEventLoopDelay} from 'node:perf_hooks'
import {sharedGame} from '../../host/large/standard.mjs'
import {Room,manifest as original,runeManifest,runeProtocol,protocol as previous,standardProtocol} from '../../host/large/room.mjs'
import {entry} from '../../host/large/entry.mjs'
import {frontier} from '../../host/large/world.mjs'
import {serve} from '../../host/large/server.mjs'
import {apply} from '../../host/large/wire.mjs'
import {encode} from '../../src/persistence/codec.ts'
import {pair} from './oracle.mjs'
import baseline from './reference.json' with {type:'json'}

const strict=process.argv.includes('--runes'),manifest=strict?runeManifest:original
const standard=strict||process.argv.includes('--standard'),protocol=strict?runeProtocol:standard?standardProtocol:previous
const rows=[],cold=[],stalls=[]
const clock=()=>performance.now()
function stats(list){
  const v=list.slice().sort((a,b)=>a-b)
  const p=n=>v[Math.ceil(n*v.length)-1]
  return {n:v.length,mean:v.reduce((x,y)=>x+y,0)/v.length,p50:p(.5),p95:p(.95),p99:p(.99),max:v.at(-1)}
}
function log(name,data){console.log((standard?'G7_':'F7_')+name,JSON.stringify(data))}
async function profile(seed,layout,size){
  const mixed=!!size,w=standard?sharedGame(seed,size||128,'encounters',strict):mixed?frontier(seed,size):pair(seed)
  const room=new Room(w,undefined,standard)
  const server=serve(room),bindings=[],states=[],count=mixed?601:150
  const cpu=new WeakMap()
  let work=0
  server.prependListener('request',(req,res)=>{
    cpu.set(req,clock())
    const end=res.end
    res.end=function(...args){work+=clock()-cpu.get(req);return end.apply(this,args)}
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  function send(i,payload,pace=0,noRead=false){
    const body=JSON.stringify({protocol,manifest,...payload})
    return new Promise((resolve,reject)=>{
      const req=request(origin+'/sync',{method:'POST',headers:{'content-type':'application/json',
        'accept-encoding':'gzip','content-length':Buffer.byteLength(body),origin,authorization:'Bearer '+room.seats[i].token}},res=>{
        if(noRead){res.pause();resolve(res);return}
        const data=[]
        res.on('error',reject)
        if(pace){res.pause();setTimeout(()=>res.resume(),pace)}
        res.on('data',x=>data.push(x))
        res.on('end',()=>{
          try{
            assert.equal(res.statusCode,200,res.statusCode===200?'':compressed.toString()+' tick '+w.tick+' '+layout)
            const compressed=Buffer.concat(data),raw=gunzipSync(compressed)
            const headerBytes=h=>Object.entries(h).reduce((n,[k,v])=>n+Buffer.byteLength(k+': '+v+'\r\n'),2)
            resolve({packet:JSON.parse(raw),request:Buffer.byteLength(body),gzip:compressed.length,decoded:raw.length,
              headers:headerBytes(req.getHeaders())+headerBytes(res.headers)+Buffer.byteLength('POST /sync HTTP/1.1\r\nHTTP/1.1 200 OK\r\n')})
          }catch(e){reject(e)}
        })
      })
      req.on('error',reject);req.end(body)
    })
  }
  const poll=(i,input=null)=>({binding:bindings[i].binding,control:bindings[i].control,
    rev:states[i]?.rev??0,cursor:states[i]?.cursor??0,part:'',index:0,input,order:null})
  try{
    const start=clock()
    const joins=await Promise.all([send(0,{join:''}),send(1,{join:''})])
    bindings.push(...joins.map(x=>x.packet))
    const initial=await Promise.all([0,1].map(i=>send(i,poll(i))))
    initial.forEach((first,i)=>states[i]=apply(null,first.packet,bindings[i].binding))
    cold.push({seed,layout,size,ms:clock()-start,first:initial[0].gzip+initial[1].gzip,joins:joins[0].gzip+joins[1].gzip,
      pages:states.map(s=>Object.keys(s.view.pages).length),parts:1})
    const stall=monitorEventLoopDelay({resolution:2})
    stall.enable()
    for(let t=0;t<count;t++){
      const at=clock()
      let capture=0
      if(mixed&&t>0&&t%50===0){
        const before=clock(),raw=encode(w)
        capture=clock()-before
        await raw
      }
      work=0
      const results=await Promise.all([0,1].map(async i=>{
        let a
        if(i&&layout==='apart'&&t<30&&w.heroes[3].regionId!==w.regions[1].id)a={travel:w.regions[1].id}
        if(mixed){
          const h=w.heroes[i?3:0],on=h.regionId===w.regions[1].id
          if(t<45&&!on)a={travel:w.regions[1].id}
          else if(on&&t>370&&h.x<=22)a={travel:w.regions[0].id}
          else a={dx:on?(t<205?i?1:-1:-1):1,dy:0,attack:true}
        }
        const result=await send(i,poll(i,{n:t+1,ctx:states[i].view.ctx,a:a??{dx:0,dy:0,attack:false}}))
        states[i]=apply(states[i],result.packet,bindings[i].binding)
        assert.equal(states[i].tick,w.tick)
        return result
      }))
      const total=k=>results[0][k]+results[1][k]
      if(!mixed&&t>=50)assert.equal(states[0].view.area.id!==states[1].view.area.id,layout==='apart')
      const before=clock()
      assert(room.step())
      const tick=clock()-before
      const row={seed,layout,size,t,gzip:total('gzip'),decoded:total('decoded'),request:total('request'),headers:total('headers'),
        sim:tick,processing:work+tick+capture,elapsed:clock()-at,capture,key:results.some(x=>x.packet.base===null),
        pages:states.map(x=>Object.keys(x.view.pages).length),positions:states.map(s=>s.view.entities['h'+s.view.self.id].x)}
      if(mixed?t>0:t>=50)rows.push(row)
      assert(row.pages.every(n=>n<=9))
    }
    stall.disable()
    stalls.push(stall.max/1e6)
    if(mixed){
      const blocked=await send(1,poll(1),0,true)
      const slow=send(1,poll(1),120)
      for(let t=0;t<12;t++){
        const {packet}=await send(0,poll(0))
        states[0]=apply(states[0],packet,bindings[0].binding)
        assert(room.step())
      }
      await slow
      blocked.destroy()
      const fresh=await send(1,{...poll(1),rev:0})
      assert.equal(apply(states[1],fresh.packet,bindings[1].binding).tick,w.tick)
    }
  }finally{server.close();server.closeAllConnections()}
}
const page=entry(protocol)
log('ENV',{node:process.version,cpu:cpus()[0].model,os:process.platform,classic:readFileSync('index.html').length,
  client:Buffer.byteLength(page),gzip:gzipSync(page,{level:1}).length})
for(const seed of [1,21,53])for(const layout of ['together','apart'])await profile(seed,layout,0)
const sizes=standard?[128,256,1000]:[128,1000]
for(const seed of [1,21,53])for(const size of sizes)await profile(seed,'mixed',size)
for(const [layout,size] of [['together',0],['apart',0],...sizes.map(n=>['mixed',n])]){
  const subset=rows.filter(r=>r.size===size&&r.layout===layout)
  const result={layout,size}
  for(const key of ['gzip','request','headers','decoded','elapsed','sim','processing'])result[key]=stats(subset.map(r=>r[key]))
  for(const [name,where] of [['capture',r=>r.capture],['day',r=>r.t===599],['key',r=>r.key],['ordinary',r=>!r.key&&!r.capture&&r.t!==599]])
    if(subset.some(where))result[name]=stats(subset.filter(where).map(r=>r.processing))
  result.missed=subset.filter(r=>r.processing>100).length
  result.kBs10Hz=result.gzip.mean/100
  result.unpacedKBs=result.gzip.mean/result.elapsed.mean
  if(!size)result.ratio=result.gzip.mean/baseline.classic.find(r=>r.layout===layout).gzip.mean
  log('PROFILE',result)
  if(standard){
    assert.equal(subset.length,size?1800:300)
    assert.ok(result.processing.p95<=10&&result.processing.p99<=25&&!result.missed,'Two-seat processing budget exceeded')
  }
}
log('COLD',{first:stats(cold.map(c=>c.first)),ms:stats(cold.map(c=>c.ms)),longestActiveLoopMs:Math.max(...stalls)})
if(process.argv[2]&&!process.argv[2].startsWith('--'))writeFileSync(process.argv[2],JSON.stringify({cold,rows}))
