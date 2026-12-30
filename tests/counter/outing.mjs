// Two wire clients, no grants. Decisions use only acknowledged local projections.
import {signpost} from '../../src/frontier.ts'
import {once} from 'node:events'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtemp,rm} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {apply} from '../../host/large/wire.mjs'
import {cellAt} from '../../host/large/pages.mjs'
import {runeManifest as manifest,runeProtocol as protocol} from '../../host/large/room.mjs'
import {serve} from '../../host/large/server.mjs'
import {openVault} from '../../host/large/vault.mjs'
import {sharedGame} from '../../host/large/standard.mjs'
import {encode,decode} from '../../src/persistence/codec.ts'
import {start} from '../runes/world.mjs'
import {tick,command,region} from '../../src/engine.ts'
import {ground} from '../../src/regions.ts'
const basin='wob.frontier:basin',camp='wob.frontier:ash-camp'
const hero=h=>[h.level,h.xp,h.kills,h.ore,h.points,h.soul.seq,h.falls]
const hash=raw=>createHash('sha256').update(raw).digest('hex')
const idle={dx:0,dy:0,attack:false}
const distance=(p,q)=>Math.abs(p.x-q.x)+Math.abs(p.y-q.y)
const learn=r=>'wob.runes:'+(r?'brand':'focus')
function choice(v,t,trace){
 const h=v.self,n=learn(h.race),p=v.entities['h'+h.id]
 if(t<155){
  if(h.learn.includes(n))return 'learn:'+n
  if(h.build.ranks[n]&&!h.build.slots[0])return 'slot:0:'+n
  if(h.build.slots[0]&&!h.soul.seq){
   const lane=[[0,-1],[1,0],[0,1],[-1,0]].findIndex(([x,y],i)=>{
    if('.,:='.includes(cellAt(v,p.x+x,p.y+y)))return true
    trace.blocked.push([t,i])
    return false
   })
   if(lane>=0)return 'cast:0:'+n+'@'+lane
  }
  if(h.soul.pending)return idle
  const b=Object.entries(v.entities).filter(([key])=>key.startsWith('b')).sort((a,b)=>distance(a[1],p)-distance(b[1],p))[0]
  if(b)return {prey:+b[0].slice(1),life:b[1].life}
 }else if(v.area.id!==basin){
  if(v.gates.some(g=>g.to===basin))return {travel:basin}
 }else{
  const sign=v.signs.find(s=>s.name==='Ash Camp')
  if(sign&&!sign.visited&&!sign.closed)return {goal:{x:sign.x,y:sign.y}}
 }
 return idle
}
async function pair(races){
 const folder=await mkdtemp(join(tmpdir(),'ash-'))
 const options={standard:true,strict:true,pair:races,create:()=>sharedGame(21,256,'encounters',true,...races)}
 let vault=await openVault(folder,options)
 const {room}=vault,w=room.w,server=serve(room)
 try{
  server.listen(0,'127.0.0.1');await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  const clients=room.seats.map(({token,id})=>{
   const trace={id,orders:[],blocked:[],hunts:0}
   async function send(data){
    const r=await fetch(origin+'/sync',{method:'POST',headers:{origin,'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({protocol,manifest,...data})})
    assert.equal(r.status,200)
    return r.json()
   }
   let who,state,n=0,pending
   async function poll(t){
    if(!who||id===4&&t===269){
     who=await send({join:who?.control??''})
     assert.equal(who.id,id)
     state=undefined
     if(t)trace.rejoined=t
    }
    const {binding,control}=who
    const ask=async(input=null,order=null)=>{
     const packet=await send({binding,control,rev:state?.rev??0,cursor:state?.cursor??0,part:'',index:0,input,order})
     state=apply(state,packet,binding)
    }
    await ask()
    if(pending){
      assert.equal(state.ack,pending.seq)
      assert.equal(state.outcome?.status,'applied',JSON.stringify([t,pending.cmd,state.outcome]))
      trace.orders.push([t,pending.cmd,state.ack]);pending=null
    }
    const a=choice(state.view,t,trace),ctx=state.view.ctx
    if(typeof a==='string')pending={seq:state.ack+1,ctx,rev:state.rev,cmd:a}
    if(a.prey!==undefined)trace.hunts++
    await ask({ctx,n:++n,a:pending?idle:a,...(a.goal?{walk:1}:{})},pending)
   }
   return {trace,poll}
  })
  const joint=[],at=[],shared=[]
  const ties=()=>w.heroes[0].life.ties.find(x=>x.id===4)?.hunts??0
  for(let t=0;t<630;t++){
    for(const [i,c] of clients.entries())if(!i||t<240||t>=269)await c.poll(t)
    const targets=room.seats.map(s=>s.held?.a?.prey)
    if(targets[0]!==undefined&&targets[0]===targets[1])joint.push([t,targets[0]])
    const old=ties(),before=clients.map(c=>hero(w.heroes[c.trace.id-1]))
    assert(vault.step())
    if(ties()>old)shared.push({tick:w.tick,before,after:clients.map(c=>hero(w.heroes[c.trace.id-1]))})
    for(const {trace} of clients)if(w.heroes[trace.id-1].notes?.visited.includes(camp))trace.visit??=w.tick
    if([155,240,269,630].includes(w.tick))at.push([w.tick,...clients.map(c=>hero(w.heroes[c.trace.id-1]))])
  }
  const raw=await encode(w)
  assert(await vault.close());vault=null
  vault=await openVault(folder,options)
  assert((await encode(vault.room.w))===raw,'Portable world changed at restart')
  const result={races,seats:clients.map(c=>c.trace),shared,jointHuntTicks:joint.length,at,restart:hash(raw)}
  console.log(JSON.stringify(result))
  for(const {trace} of clients){
   const h=w.heroes[trace.id-1]
   assert(h.level>=2&&h.soul.seq>0&&h.build.slots[0]===learn(h.race)&&trace.visit<240&&trace.orders.length===3)
  }
  assert.equal(clients[1].trace.rejoined,269)
 }finally{
  server.close();server.closeAllConnections()
  await vault?.close(false);await rm(folder,{recursive:true,force:true})
 }
}
async function solo(race){
 let w=start(race,false,21,256),visit
 const n=learn(race)
 while(w.tick<630){
   const h=w.heroes[0],r=region(w,h)
   let a={}
   if(w.tick<155){
     if(h.points&&!h.build.ranks[n])assert(command(w,h,'learn:'+n))
     if(h.build.ranks[n]&&!h.build.slots[0])assert(command(w,h,'slot:0:'+n))
     if(h.build.slots[0]&&!h.soul.seq)a={slot:0,expected:n,aim:{dir:w.tick%4}}
     else if(!h.soul.pending)a={prey:r.beasts.filter(b=>!b.spawn).sort((a,b)=>distance(h,a)-distance(h,b))[0]?.id}
   }else if(r.id!==basin)a={travel:basin}
   else if(!visit){
     const s=ground(r).sites.find(p=>p.id===camp)
     a={goal:{x:s.x,y:s.y}}
   }
   tick(w,a);signpost(region(w,h),h)
   if(h.notes?.visited.includes(camp))visit??=w.tick
   if(w.tick===269){const raw=await encode(w);w=await decode(raw);assert.equal(hash(await encode(w)),hash(raw))}
 }
 const h=w.heroes[0]
 console.log(JSON.stringify({solo:race,visit,final:hero(h)}))
 assert(visit&&h.soul.seq>0&&h.build.slots[0]===n)
}
for(const race of [0,1]){
 for(const other of [0,1])await pair([race,other])
 await solo(race)
}
