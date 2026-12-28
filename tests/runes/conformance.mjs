// Extra paired acceptance checks run from the built checkout.
import assert from 'node:assert/strict'
import {start} from '../runes/world.mjs'
import {tick,command,switchHero,region} from '../../src/engine.ts'
import {origins,options,choice,compileTree,book,source} from '../../src/runes.ts'
import {paint,toggleSteel} from '../../src/world.ts'
import {camera} from '../../src/camera.ts'
import {selectPet} from '../../src/pets.ts'
import {decode,encode,digest} from '../../src/persistence/codec.ts'
import {factionsIn} from '../../src/extensions.ts'
import {rewrite} from '../persistence/mutate.mjs'
import {practice} from '../../src/runebot.ts'
import {client} from '../large/client.mjs'
import {Room} from '../../host/large/room.mjs'
import {panelFor} from '../../src/runepanel.ts'
import {aimFor} from '../../src/aim.ts'
const panel=panelFor(book,origins,aimFor)
const permutations=a=>a.length?a.flatMap(t=>permutations(a.filter(k=>k!==t)).map(p=>[t,...p])):[[]]
const paths=n=>[1,2,3,4].map(i=>book[5*n+i].id)
const output=(trial,row)=>console.log(JSON.stringify({trial,...row}))
const act=h=>Object.assign(h,{level:5,points:4})
for(const race of [0,1]){
 const w=start(race),h=w.heroes[0],other=paths(1-race),own=paths(race)
 const plain=structuredClone(h.build)
 act(h)
 let attempts=0
 for(const order of permutations(own)){
  h.build=structuredClone(plain);h.points=4
  for(const id of [...order,...order]){
   const ok=!h.build.ranks[id]&&(id!==own[1]||!!h.build.ranks[own[0]])
   const before=JSON.stringify(h)
   assert.equal(command(w,h,'learn:'+id),ok)
   if(!ok)assert.equal(JSON.stringify(h),before)
   assert.equal(h.points+Object.keys(h.build.ranks).length,4)
   attempts++
  }
  assert.equal(h.points,0)
 }
 output('permutations',{race,orders:24,attempts})
 h.build=structuredClone(plain);h.points=4
 for(const id of other){
  assert(!panel.tree(h,id).includes(id))
  const before=JSON.stringify(w)
  for(const cmd of ['learn:'+id,'slot:0:'+id,'equip-'+id,'attune-'+id])assert(!command(w,h,cmd))
  assert.equal(JSON.stringify(w),before)
  assert(!choice(h,{slot:0,expected:id},0))
 }
 assert(panel.tree(h,own[2]).includes(own[2]))
 const phantom=structuredClone(book)
 phantom[race*5+1].parent=other[0]
 assert.throws(()=>compileTree(phantom))
 for(let n=0;n<4;n++)practice(w,h,command,()=>{})
 assert.equal(h.points,0)
 for(const a of own)assert(h.build.slots.includes(a))
 for(const a of other)assert(!h.build.slots.includes(a))
 const clean=await encode(w)
 for(let i=0;i<4;i++){
  await assert.rejects(decode(await rewrite(clean,obj=>{
   const b=obj.heroes[0].build
   b.ranks[other[i]]=1;delete b.ranks[own[i]]
   b.slots[b.slots.indexOf(own[i])]=other[i]
  })))
 }
 const bad=await decode(clean),good=await decode(clean)
 const effects=tick(bad,{attack:true,slot:0,expected:other[0]})
 assert.deepEqual(effects,tick(good))
 assert.equal(await encode(bad),await encode(good))
 const otherFaction=factionsIn(w)[1-race].id
 assert(command(w,h,'pledge-'+otherFaction))
 tick(w,{burst:true,aim:{dir:1}})
 assert(h.soul.pending)
 const c=structuredClone(h.soul)
 assert(switchHero(w,{name:'Cloud',race:1-race,affinity:0},'auto'))
 assert.deepEqual(h.soul,c)
 assert(switchHero(w,{id:1},'auto'))
 assert.deepEqual(h.soul,c)
 const loaded=await decode(await encode(w))
 assert.equal(loaded.heroes[0].soul.id,origins[race].id)
 assert.equal(loaded.heroes[0].faction,1-race)
 output('permissions',{race,foreign:other.length,branch:source(h.race),allegiance:h.faction,preserved:c.id})
 const old=start(race),alt=start(race),pen=new Proxy({canvas:{width:640,height:320}},{get:(o,k)=>o[k]??(()=>({addColorStop(){}}))})
 for(let i=0;i<360;i++){
   const a={attack:true,burst:i%28===0,aim:{dir:i%4}}
   selectPet('none');const before=tick(old,a)
   if(i%2===0)toggleSteel()
   selectPet('Moon moth')
   if(i%12===0)paint(pen,pen.canvas,alt,camera(region(alt),alt.heroes[0],i%24===0,i/12%3),!!(i%24),i*17,[])
   assert.deepEqual(tick(alt,a),before)
   assert.equal(JSON.stringify(old),JSON.stringify(alt))
 }
 assert.equal(await encode(old),await encode(alt))
 output('appearance',{race,frames:30,ticks:360,world:await digest(await encode(old))})
}
function setup(w){
 const room=new Room(w,undefined,true)
 const clients=[0,1].map(i=>client(room,i))
 for(const c of clients)c.poll(0)
 return {room,clients}
}
function order(c,n,cmd){
 c.poll(n,{order:{cmd,seq:n,rev:c.state.rev,ctx:c.state.view.ctx}})
}
for(const origin of [1,0]){
 const w=start(origin,true,21,128,true,1-origin)
 const [a,b]=[w.heroes[0],w.heroes[3]]
 for(const h of [a,b])act(h)
 const {room,clients}=setup(w)
 for(let i=0;i<2;i++)order(clients[i],1,'learn:'+paths(1-[a,b][i].race)[0])
 assert(room.step(5))
 for(const [i,c] of clients.entries()){
  assert.equal([a,b][i].points,4);c.poll(6)
  order(c,2,'learn:'+paths([a,b][i].race)[0])
 }
 assert(room.step(7))
 assert.equal(a.points,3);assert.equal(b.points,3)
 for(const h of [a,b]){
  const rival=w.heroes.find(q=>q.id!==h.id&&q.faction===h.faction&&!q.owned)
  act(rival)
  assert(command(w,rival,'trial'))
  assert(command(w,h,'trial'))
 }
 assert.equal(w.duels.length,2)
 const {room:arena,clients:duo}=setup(await decode(await encode(w)))
 for(const [i,c] of duo.entries()){
   assert(c.state.view.area.arena)
   order(c,1,'burst@1')
 }
 assert(arena.step(3))
 const cold=await decode(await encode(arena.w))
 for(const [i,c] of duo.entries()){
   c.poll(4)
   const view=c.state.view
   assert(view.magic.tells.length>0)
   assert(view.magic.tells.every(t=>t.owner===arena.seats[i].id))
 }
 for(let t=1;t<=300;t++){
   const inputs=new Map([[4,{attack:true}]])
   assert.deepEqual(tick(cold,{attack:true},inputs),tick(arena.w,{attack:true},inputs))
 }
 assert.equal(await encode(cold),await encode(arena.w))
 output('hosted',{host:origin,sameTickTrials:2,isolated:true,reloadTicks:300,after:await digest(await encode(cold))})
}
