// Replays one selected goal, as the hosted client retains it until arrival.
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
const version='g25'
const load=path=>import(pathToFileURL(resolve(version==='g23'?process.env.WOB_G23:'.',path)))
const {Room}=await load('host/large/room.mjs'),{client}=await load('tests/large/client.mjs')
const e=Object.assign({},...await Promise.all(['regions','engine','persistence/codec','trails'].map(s=>load('src/'+s+'.ts'))))
const {visible}=await load('host/large/pages.mjs')
const digest=data=>createHash('sha256').update(data).digest('hex')
async function run(seed,stamp,x,y,restart,delay){
 const goal={x,y}
 const raw=read(process.argv[2]+'/small-'+seed+'-'+(stamp<380||stamp===413?'before-':'')+stamp+'.wob.json','utf8')
 let room,cs
 async function join(s){
  room=new Room(await e.decode(s),undefined,true)
  cs=[0,1].map(i=>client(room,i,room.w.tick*100))
  for(const c of cs)c.poll(room.w.tick*100)
 }
 await join(raw)
 for(let n=1;n<=delay;n++){
    const now=(room.w.tick+1)*100
    for(const c of cs)c.poll(now,{input:{ctx:c.state.view.ctx,n,a:{dx:0,dy:0,attack:false}}})
    assert(room.step(now))
  }
  const r=room.w.regions[1],start=e.player(room.w),snap=cs[0].state.view
 if(e.occupant(r,goal))return {seed,stamp,x,y,delay,stop:'unavailable'}
  assert(e.open(r,goal)&&e.reachable(r,goal,start))
  for(const c of cs)c.poll(room.w.tick*100)
 const first=cs[0].state.view
 assert(!Object.entries(first.entities).some(([id,v])=>id.startsWith('b')&&!e.dist(v,goal)))
 assert(!first.gates?.some(v=>!e.dist(v,goal)))
 const watch=e.trailWatch(),log=[],restarts=[]
 const falls=start.falls,kills=start.kills
 let stop='timeout',notice=null
 for(let n=1;n<=260;n++){
  if(restart&&[2,9,17,51,80].includes(n)){await join(await e.encode(room.w));restarts.push(room.w.tick)}
  const v=cs[0].state.view
  if(!visible(v.area,v.entities['h'+v.self.id],goal)){stop='outside';break}
  const now=(room.w.tick+1)*100
  cs.forEach((c,i)=>c.poll(now,{input:{ctx:c.state.view.ctx,n:n+delay,...(i?{}:{walk:1}),a:i?{dx:0,dy:0,attack:false}:{goal}}}))
  assert.equal(room.seats[0].sample,n+delay)
  assert(room.step(now))
  const w=room.w,h=e.player(w),a=w.regions[1]
  log.push([w.tick,h.x,h.y,h.hp,a.beasts.filter(b=>!b.spawn&&e.dist(b,h)<=12).map(b=>[b.id,b.x,b.y])])
  if(h.falls>falls){stop='fall';break}
  if(!e.dist(h,goal)){stop='arrived';break}
  if(watch.observe(w,goal)){
    notice=w.tick
    const s=room.seats[0]
    assert(!s.held&&s.nav.tick===notice&&s.nav.status==='stopped')
    stop=s.nav.reason
    break
  }
 }
 const h=e.player(room.w)
 return {version,delay,seed,stamp,x,y,stop,tick:room.w.tick,notice,falls:h.falls-falls,kills:h.kills-kills,restarts,digest:digest(await e.encode(room.w)),log}
}

for(const delay of [1,2,5,10,20,30])for(const [seed,stamp,x,y] of [[1006,413,46,93],[1007,349,79,93],[1007,385,78,94]]){
 const {log,...result}=await run(seed,stamp,x,y,false,delay)
 console.log(JSON.stringify(result))
 assert(['arrived','occupied','unavailable','blocked'].includes(result.stop)&&!result.kills&&!result.falls)
}
