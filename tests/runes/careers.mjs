// One predeclared seed per job. The first eight use an unchanged roster up to 60k.
import {hear} from './watch.mjs'
import {listen} from '../forge/ledger.mjs'
const {start}=await import('./world.mjs')
const {switchHero,tick,player,atCamp,region}=await import('../../src/engine.ts')
const {dist,camp,open}=await import('../../src/regions.ts')
const {newLife}=await import('../../src/history.ts')
const {soul}=await import('../../src/runes.ts')
const {encode,decode}=await import('../../src/persistence/codec.ts')
const {duelFor}=await import('../../src/arena.ts')
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const seed=Number(process.argv[2])
assert(seed>=2001&&seed<=2024)
function walk(r,h){
 const q=[[h.x,h.y,0]],seen=new Set()
 for(const [x,y,d] of q){
   if(dist({x,y},camp(r,h.homeCamp))<=1)return d
   for(const [i,j] of [[0,1],[0,-1],[-1,0],[1,0]]){
     const p={x:x+i,y:y+j},k=p.y*r.width+p.x
     if(open(r,p)&&!seen.has(k)){seen.add(k);q.push([p.x,p.y,d+1])}
   }
 }
 return null
}
for(const race of [0,1])for(const persona of ['Explorer','Warden','Hunter']){
 const w=start(race,false,seed,256),h=w.heroes[0],id=soul(h).id
 const natural=persona==='Explorer'
 if(!natural){h.persona=persona;h.life=newLife(persona)}
 assert(switchHero(w,{name:'Sky',race:1-race,affinity:0},'auto'))
 const log={seed,race,persona,natural,id,learn:null,equip:null,cast:null,hit:null,variant:null,funded:null,cost:null,entered:null,seam:null,returned:null,crown:null,eligible:0,away:0,payments:[],fallsAt:[],nearest:{},abilities:{},credited:0}
 const paid=new Map(),credit=new Set()
 hear((kind,a,seq,n,node)=>{
   if(a.id!==1)return
   if(kind==='cast'){
     assert(!paid.has(seq));paid.set(seq,node)
     log.cast??=w.tick+1
     log.abilities[node]=(log.abilities[node]??0)+1
   }
   if(kind==='credit'){
     assert(paid.has(seq)&&!credit.has(seq));credit.add(seq)
     log.credited++
     log.hit??=w.tick+1
     if(h.build.ranks[paid.get(seq)])log.variant??=[w.tick+1,paid.get(seq)]
   }
 })
 listen((event,d,r,a,before,prior,ok)=>{
   if(a.id!==1)return
   if(event==='wound'&&a.hp<=before){
     log.fallsAt.push({tick:d.tick,region:r.id,clock:r.clock,x:a.x,y:a.y,level:a.level,rank:a.reinforcement,ore:a.ore,channel:a.soul.channel,
       lastCast:a.soul.seq,pending:a.soul.pending?.id,attackers:r.beasts.filter(b=>!b.spawn&&dist(b,a)<=1).map(b=>b.boss||b.kind)})
   }
   if(event==='turn'&&a.ore>=3&&a.reinforcement<3){
     const gap=dist(a,camp(r,a.homeCamp))
     if((log.nearest[r.id]?.gap??Infinity)>gap)log.nearest[r.id]={gap,tick:d.tick,x:a.x,y:a.y,reason:a.trip?.reason||a.journey||a.life.goal}
     if(atCamp(r,a)&&!duelFor(d,a))log.eligible++
     else log.away++
   }
   if(event==='forge'&&ok){
     assert(atCamp(r,a)&&before===a.ore+3&&a.reinforcement===prior+1)
     log.payments.push([d.tick,r.clock,r.id,a.x,a.y,before,a.ore,prior,a.reinforcement])
   }
 })
 let prev
 const end=natural&&seed<=2008?60000:12000
 for(let t=1;t<=end;t++){
   tick(w)
   assert(h.mode==='auto'&&player(w).id===5&&soul(h).id===id)
   if(h.build.slots.some(Boolean))log.equip??=t
   if(Object.keys(h.build.ranks).length)log.learn??=t
   const r=region(w,h)
   if(!log.funded&&h.ore>=3){log.funded=t;log.cost=walk(r,h)}
   if(w.crowns.includes(h.id))log.crown??=t
   if(r===w.regions[1]){
     log.entered??=t
     if(prev&&h.falls===prev.falls&&Math.abs(h.x-prev.x)+Math.abs(h.y-prev.y)===1&&((h.x>>5)!==(prev.x>>5)||(h.y>>5)!==(prev.y>>5)))log.seam??=t
     prev={x:h.x,y:h.y,falls:h.falls}
   }else{prev=null;if(log.seam&&r===w.regions[0])log.returned??=t}
   if(t===12000||t===60000){
     const raw=await encode(w),copy=await decode(raw)
     assert.equal(await encode(copy),raw)
     const reclaimed=switchHero(copy,{id:1},'auto')
     if(reclaimed)assert.deepEqual(player(copy).soul,h.soul)
     assert.equal(h.falls,log.fallsAt.length)
     assert(log.eligible===log.payments.length&&log.eligible===h.reinforcement)
     for(const a of w.heroes)soul(a)
     const complete=!!(log.learn&&log.equip&&log.variant&&log.returned&&log.payments.length&&reclaimed)
     console.log(JSON.stringify({...log,t,reclaimed,complete,level:h.level,ore:h.ore,rank:h.reinforcement,falls:h.falls,kills:h.kills,roster:w.heroes.length,held:w.crowns,memories:h.memories}))
     if(complete&&natural&&process.env.WOB_STORIES)writeFileSync(process.env.WOB_STORIES+'/'+seed+'-'+race+'-'+t+'.wob.json',raw)
   }
 }
 listen()
}
