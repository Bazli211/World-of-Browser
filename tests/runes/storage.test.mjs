import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {tick,command,switchHero} from '../../src/engine.ts'
import {encode,decode,digest} from '../../src/persistence/codec.ts'
import {MemoryStore} from '../../src/persistence/database.ts'
import {Vault} from '../../src/persistence/vault.ts'
import {catalogue} from '../../src/persistence/souls.ts'
import {policy,book,origins} from '../../src/runes.ts'
import {rewrite} from '../persistence/mutate.mjs'
import {Room,runeManifest,manifest} from '../../host/large/room.mjs'
import {openVault} from '../../host/large/vault.mjs'
import {apply} from '../../host/large/wire.mjs'
import {start} from './world.mjs'

test('E | Policy pin, complete validation after checksumming, safe refusal',async()=>{
 assert.equal(await digest(JSON.stringify([policy,origins,book])),catalogue)
 const w=start()
 tick(w,{burst:true,aim:{dir:1}})
 const raw=await encode(w)
 assert.equal(JSON.parse(raw).manifest.schemas.simulation,5)
 assert.equal(await encode(await decode(raw)),raw)
 for(const mutation of [
   w=>w.progression.revision++,w=>w.heroes[0].soul.id=origins[1].id,w=>w.heroes[0].skill='wob.moonrise:gleam',
   w=>w.heroes[0].soul.channel++,w=>w.heroes[0].soul.pending.owner++,w=>w.heroes[0].soul.pending.base++,
   w=>w.heroes[0].soul.pending.due++,w=>w.heroes[0].soul.form++,w=>w.heroes[0].soul.free=true,
   w=>w.heroes[0].build.slots[0]=book[1].id,w=>w.heroes[0].build.ranks[book[2].id]=1,
   w=>w.heroes[0].affinity=1,w=>w.heroes[0].soul.pending.zone='Vale',w=>w.heroes[0].soul.pending.origin.x++,
   w=>w.heroes[0].soul.pending.cells[0].x++,w=>w.heroes[0].soul.pending.rank++,
   (w,m,meta)=>meta.catalogue='wrong'
 ])await assert.rejects(decode(await rewrite(raw,mutation)),String(mutation))
})
test('E | Save on each side of cast and pulse, duel, retirement and forge',async()=>{
 async function paired(w){
  const raw=await encode(w),a=await decode(raw),b=await decode(raw)
  assert.equal(await encode(a),raw)
  for(let n=0;n<300;n++){
   const input={attack:true,burst:n%39===0,aim:{dir:1}}
   assert.deepEqual(tick(a,input),tick(b,input))
   if(!n)assert.equal(await encode(a),await encode(b))
  }
  assert.equal(await encode(a),await encode(b))
 }
 for(const race of [0,1]){
  const w=start(race),h=w.heroes[0]
  h.ore=3
  assert(command(w,h,'forge:0'))
  await paired(w)
  tick(w,{burst:true,aim:{dir:1}})
  for(let n=1;n<=7;n++){
   if([1,2,3,6,7].includes(n))await paired(w)
   tick(w)
  }
  assert(switchHero(w,{name:'Mira',race:1,affinity:1},'auto'))
  await paired(w)
  const rival=w.heroes.find(a=>a.faction===h.faction&&a!==h)
  for(const a of [h,rival]){Object.assign(a,{level:3,points:2});assert(command(w,a,'trial'))}
  await paired(w)
  tick(w);await paired(w)
 }
})
test('E | Contended save and low quota preserve both copies',async()=>{
 const db=new MemoryStore(),v=new Vault(db),w=start(1)
 const a=await(await v.preview(await encode(w))).confirm()
 tick(w,{burst:true,aim:{dir:1}})
 await a.save(w)
 const b=await v.takeover(a.id)
 const good=(await v.read(a.id)).raw
 tick(w)
 await assert.rejects(a.save(w))
 db.quota=1
 await assert.rejects(b.save(w))
 assert.equal((await v.read(a.id)).raw,good)
 assert.equal((await decode(await encode(w))).tick,2)
})
test('E | Two active seats, dropped response, restart, durable acknowledgement, no stale debit',async t=>{
 const path=await mkdtemp(join(tmpdir(),'wob-runes-'))
 t.after(()=>rm(path,{recursive:true,force:true}))
 const options={standard:true,strict:true,create:()=>start(1,true)}
 let v=await openVault(path,options)
 const connect=(room,s)=>{
   const base={protocol:room.protocol,manifest:runeManifest}
   const {binding,control}=room.exchange(s,{...base,join:''},0)
   let state
   return (order=null)=>{
     const packet=room.exchange(s,{...base,binding,control,rev:state?.rev??0,cursor:state?.cursor??0,part:'',index:0,input:null,order},10)
     state=apply(state,structuredClone(packet),binding)
     return packet
   }
 }
 const room=v.room
 assert.throws(()=>room.exchange(room.seats[0],{manifest,protocol:'wob-coop-6',join:''},0))
 const seats=room.seats.map(s=>connect(room,s)),orders=[]
 for(const [i,poll] of seats.entries()){
   const f=poll()
   assert(f.v.magic&&f.v.self.soul)
   orders[i]={seq:1,rev:f.r,ctx:f.v.ctx,cmd:'burst@1'}
   poll(orders[i])
 }
 assert(room.step(50))
 for(const s of room.seats)assert.equal(room.w.heroes[s.id-1].soul.seq,1)
 assert(await v.save())
 const raw=await encode(room.w)
 await v.close(false)
 await assert.rejects(openVault(path,{standard:true}),/era/)
 v=await openVault(path,options)
 try{
   for(const i of [1,0]){
     const s=v.room.seats[i],poll=connect(v.room,s)
     assert.equal(poll(orders[i]).o.status,'applied')
     assert.equal(s.ack,1)
     assert.throws(()=>poll({...orders[i],cmd:'guard'}),/conflict/)
   }
   assert.equal(await encode(v.room.w),raw)
   assert(v.room.step(60))
   assert(v.room.seats.every(s=>v.room.w.heroes[s.id-1].soul.seq===1))
 }finally{await v.close(false)}
})

test('E | Live versus cold after guided Turn, pending ash, re-entry, with 300 subsequent ticks',async()=>{
 for(const race of [0,1]){
  const w=start(race),h=w.heroes[0]
  Object.assign(h,{level:3,points:2})
  if(!race){
    for(const id of ['focus','turn'])assert(command(w,h,'learn:wob.runes:'+id))
    assert(command(w,h,'slot:0:wob.runes:turn'))
    tick(w,{slot:0,expected:'wob.runes:turn',aim:{dir:1,pivot:1,turn:1}})
    tick(w,{guide:1})
    assert(h.soul.pending?.guided)
  }else{tick(w,{burst:true,aim:{dir:1}});tick(w);tick(w);assert(w.regions[0].residue.length)}
  const b=await decode(await encode(w))
  for(let i=0;i<300;i++){
    const a={attack:true,burst:i%36===0,travel:w.regions[1].id}
    assert.deepEqual(tick(w,a),tick(b,a))
    if(!i)assert.equal(await encode(w),await encode(b))
  }
  assert.equal(await encode(w),await encode(b))
 }
})

test('H | Strict Howler credit survives lost payout, repeated order and cold rejoin in either seat',async t=>{
 const {client}=await import('../large/client.mjs')
 for(const i of [0,1]){
  const path=await mkdtemp(join(tmpdir(),'wob-howler-'))
  t.after(()=>rm(path,{recursive:true,force:true}))
  const opts={standard:true,strict:true,create:()=>{
   const w=start(1-i,true,21,128,true,i)
   const h=w.heroes[i?3:0],b=w.regions[0].beasts.find(b=>b.boss)
   Object.assign(h,{x:b.x-1,y:b.y})
   b.hp=4
   return w
  }}
  const v=await openVault(path,opts),{room}=v
  const players=[0,1].map(k=>client(room,k))
  for(const c of players)c.poll(0)
  const c=players[i],order={seq:1,ctx:c.state.view.ctx,rev:c.state.rev,cmd:'burst@1'}
  c.send(1,{order})
  assert(room.step(2))
  assert(await v.save())
  for(let n=3;n<=4;n++)assert(room.step(n))
  const wallets=r=>r.seats.map(s=>{
   const h=r.w.heroes[s.id-1]
   return [h.kills,h.xp,h.ore,h.gold,h.mastery,h.soul.seq]
  })
  const after=wallets(room)
  assert.deepEqual(after[i],[1,40,2,2,1,1])
  assert.deepEqual(after[1-i],[0,0,0,0,0,0])
  assert.equal(room.w.regions[0].beasts.find(b=>b.boss).spawn,603)
  assert.equal(c.send(5,{order}).o.status,'applied') // deliberately discard
  assert(await v.save())
  const expected=await encode(room.w)
  await v.close(false)
  const cold=await openVault(path,opts)
  try{
   const retry=client(cold.room,i)
   retry.poll(0)
   assert.equal(retry.send(1,{order}).o.status,'applied')
   assert.equal(await encode(cold.room.w),expected)
   for(let n=2;n<=9;n++)assert(cold.room.step(n))
   assert.deepEqual(wallets(cold.room),after)
  }finally{await cold.close(false)}
 }
})
