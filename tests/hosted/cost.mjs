// Logical request and response body bytes per seat. As in the HTTP benchmark,
// serialize both ways, but exclude compression and transport from the CPU cost.
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {road,neutral,walk} from './fixture.mjs'
import {client} from '../large/client.mjs'
import {entry} from '../../host/large/entry.mjs'
import {standardProtocol} from '../../host/large/room.mjs'
const bytes=x=>Buffer.byteLength(x)
const zip=x=>gzipSync(x,{level:1}).length
const page=entry(standardProtocol)
console.log('G25_PAGE',JSON.stringify({bytes:bytes(page),gzip:zip(page)}))
for(const phase of ['idle','progress','stall','recover']){
  const rows=[],cpu=[]
  for(let repeat=0;repeat<6;repeat++){
    const {room,r}=road(),clients=[0,1].map(i=>client(room,i))
    for(const c of clients)c.poll(0)
    if(phase==='progress')for(const i of [0,1])r.beasts[i].y++
    for(let n=1;n<=30;n++){
      if(phase==='recover'&&n===27)for(const i of [0,1])r.beasts[i].y++
      const t=n*100
      let processing=0
      for(const [i,c] of clients.entries()){
        const stop=c.state.view.nav,now=phase==='recover'&&n>=27?2:1
        const moving=phase!=='idle'&&stop?.id!==now
        const req=c.request(moving?walk(n,i,now,phase==='progress'?{x:i?46:30,y:8}:undefined):
          {input:{n,ctx:1,a:neutral}})
        const body=JSON.stringify(req),start=performance.now()
        const out=JSON.stringify(room.exchange(room.seats[i],JSON.parse(body),t))
        processing+=performance.now()-start
        c.accept(JSON.parse(out))
        if(phase!=='recover'||n>=25)rows.push([bytes(body),bytes(out),zip(out)])
      }
      const start=performance.now()
      assert(room.step(t))
      if(phase!=='recover'||n>=25)cpu.push(processing+performance.now()-start)
      for(const s of room.seats)assert(!s.walk||s.walk.recent.length<=16)
    }
    if(phase==='stall')assert(room.seats.every(s=>s.nav.reason==='occupied'&&!s.walk))
    if(phase==='recover')assert(room.seats.every(s=>s.nav.id===2&&s.nav.status==='arrived'))
  }
  const mean=i=>rows.reduce((a,r)=>a+r[i],0)/rows.length
  cpu.sort((a,b)=>a-b)
  console.log('G25_COST',JSON.stringify({phase,pairs:cpu.length,request:mean(0),response:mean(1),gzip:mean(2),
    memory:process.memoryUsage(),p50:cpu[Math.ceil(cpu.length*.5)-1],p95:cpu[Math.ceil(cpu.length*.95)-1],p99:cpu[Math.ceil(cpu.length*.99)-1],max:cpu.at(-1)}))
  assert(cpu[Math.ceil(cpu.length*.95)-1]<=10)
}
