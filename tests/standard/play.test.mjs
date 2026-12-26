import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {prepareFrontier,signpost} from '../../src/frontier.ts'
import {player,tick,switchHero} from '../../src/engine.ts'
import {ground,dist,live,tile} from '../../src/regions.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import {MemoryStore} from '../../src/persistence/database.ts'
import {probe} from '../../src/persistence/vault.ts'
import {sharedGame} from '../../host/large/standard.mjs'
import {openVault} from '../../host/large/vault.mjs'
import {client} from '../large/client.mjs'
import {entry} from '../../host/large/entry.mjs'

function fresh(seed=1,size=128,name='Rowan',race=0,element=0){
  const d=prepareFrontier(seed,size,name,race,element)
  while(!d.stage.slice()){}
  return d.finish()
}
test('Classic bytes and isolated Standard build',async()=>{
  const classic=await readFile('index.html'),html=await readFile('Standard.html','utf8')
  assert.equal(createHash('sha256').update(classic).digest('hex'),'fcf8e627dc56e8b901ae89dcbbe6017c33e25d61ec6bfc5377c84c7dad9c0524')
  assert.ok(Buffer.byteLength(html)<512000)
  assert.doesNotMatch(html,/\bfetch\(|WebSocket\(|<script src=|<link rel="stylesheet"|\/\* #standard/)
  console.log({classic:classic.length,standard:Buffer.byteLength(html),host:Buffer.byteLength(entry())})
})
test('Level one, eight starts, duplicate-name fallback, no demo grants',async()=>{
  for(const race of [0,1])for(const element of [0,1,2,3]){
    const w=await decode(await encode(fresh(4294967295,128,'Arden',race,element)))
    assert.equal(player(w).affinity,element)
    assert.equal(player(w).race,race)
    assert.equal(w.heroes[3].name,'Kara')
    assert.ok(w.heroes.every(h=>h.level===1&&h.mastery===0&&!h.build.slots.some(Boolean)))
    assert.ok(!w.crowns.some(Boolean)&&!w.duels.length)
  }
  assert.throws(()=>fresh(-1))
  assert.throws(()=>fresh(0,1001))
})
for(const [size,policy] of [[128,'encounters'],[256,'legacy'],[256,'encounters'],[1000,'encounters']])test('Vale to Sun Spire and home · seed 1 · '+size+' '+policy,async()=>{
  const draft=prepareFrontier(1,size,'Rowan',0,0,false,policy)
  while(!draft.stage.slice()){}
  let w=draft.finish(),r=w.regions[1],h=player(w)
  const target=ground(r).sites.find(s=>s.name==='Sun Spire')
  const enter=()=>{
    while(w.tick<100&&h.regionId!==r.id)tick(w,{travel:r.id})
    assert.equal(h.regionId,r.id)
  }
  enter()
  const entryTick=w.tick
  let observed=0,first=null,quiet=0,longest=0,entered
  const crossings=[]
  function report(){
    if(h.regionId!==r.id)return
    if(live(r,h,6).length){first??=w.tick;quiet=0}
    else longest=Math.max(longest,++quiet)
    const bridge=tile(r,h)==='='
    if(bridge&&!entered)entered={tick:w.tick,x:h.x}
    if(!bridge&&entered){
      if(Math.abs(h.x-entered.x)===3)crossings.push([entered.tick,w.tick,h.y,Math.sign(h.x-entered.x)])
      entered=undefined
    }
    signpost(r,h)
  }
  report()
  while(dist(h,target)&&w.tick<6000){
    tick(w,{goal:target,attack:true})
    report()
    if(w.heroes[3].trip)observed++
    if(w.tick===300){
      const raw=await encode(w)
      const restored=await decode(raw)
      assert.equal(await encode(restored),raw)
      assert.deepEqual(restored.heroes[3].trip,w.heroes[3].trip)
      w=restored;h=player(w);r=w.regions[1]
    }
  }
  // In fresh 256 worlds Arden can visit Ember Reach before choosing Basin.
  // Keep the original outbound overlap assertion on the historical route.
  if(size!==256||policy==='legacy')assert.ok(observed>0)
  assert.equal(dist(h,target),0)
  assert.ok(h.notes.visited.includes(target.id))
  const arrival=w.tick
  while(h.regionId!==w.regions[0].id&&w.tick<12000){tick(w,{travel:w.regions[0].id,attack:true});report();if(w.heroes[3].trip)observed++}
  assert.ok(observed>0)
  assert.equal(h.regionId,w.regions[0].id)
  const restored=await decode(await encode(w))
  assert.ok(player(restored).notes.visited.includes(target.id))
  assert.equal(h.falls,0)
  assert.deepEqual(crossings.map(c=>c[3]),[1,-1])
  console.log('G4_ROUTE',JSON.stringify({size,entryTick,arrival,back:w.tick,crossings,first,longest,falls:h.falls,visits:h.notes.visited,arden:w.heroes[3].notes.visited}))
  console.log({size,entryTick,arrival,back:w.tick,observed,falls:h.falls,arden:w.heroes[3].notes.visited})
})
test('New writers fence the old tab, preserve recovery and fork portable data',async()=>{
  const db=new MemoryStore(),v=await probe(db)
  const a=await (await v.preview(await encode(fresh()))).confirm()
  const w=a.world
  tick(w);await a.save(w)
  const b=await v.takeover(a.id)
  tick(w);await assert.rejects(a.save(w))
  assert.equal((await v.read(a.id)).tick,1)
  tick(b.world);db.quota=1
  await assert.rejects(b.save(b.world))
  assert.equal((await v.read(a.id)).tick,1)
  const raw=await encode(b.world)
  db.quota=Infinity
  const copy=await (await v.preview(raw)).confirm()
  assert.notEqual(copy.id,a.id)
  assert.equal(copy.tick,2)
  await assert.rejects(v.preview(raw.slice(0,-10)))
  assert.equal(await v.selected(),copy.id)
  await b.save(b.world)
  assert.equal((await v.read(a.id)).tick,2)
})
test('Arden can be reclaimed during a trip and retired to dormancy',async()=>{
  const w=fresh(1,256),a=w.heroes[3]
  while(!a.trip&&w.tick<2000)tick(w)
  assert.ok(a.trip)
  assert.ok(switchHero(w,{id:4},'auto'))
  assert.equal(a.trip,undefined)
  assert.ok(switchHero(w,{id:1},'dormant'))
  const fixed=[a.x,a.y,a.kills]
  for(let i=0;i<180;i++)tick(w)
  assert.deepEqual([a.x,a.y,a.kills],fixed)
  assert.equal((await decode(await encode(w))).heroes[3].mode,'dormant')
})
test('Two new seats, ordinary travel, disk checkpoint, restart, portable copy',async()=>{
  const folder=await mkdtemp(join(tmpdir(),'wob-g-'))
  let v
  try{
    v=await openVault(folder,{create:()=>sharedGame(1,1000)})
    const {room}=v,w=room.w
    const clients=[client(room,0),client(room,1)]
    clients.forEach(c=>c.poll(0))
    const to=w.regions[1].id
    for(let n=1;n<=48;n++){
      const now=n*100
      for(const [i,c] of clients.entries()){
        const ctx=c.state.view.ctx
        const a=i===0&&w.heroes[0].regionId!==to?{travel:to}:{dx:0,dy:0,attack:false}
        c.poll(now,{input:{n,ctx,a}})
      }
      assert.ok(room.step(now))
    }
    assert.equal(w.heroes[0].regionId,to)
    assert.equal(w.heroes[3].regionId,w.regions[0].id)
    assert.equal(w.heroes[4].name,'Arden')
    const raw=await encode(w)
    assert.ok(await v.close());v=undefined
    v=await openVault(folder)
    assert.equal(await encode(v.room.w),raw)
    const file=join(folder,'copy.json')
    await v.exportTo(file)
    assert.equal(await readFile(file,'utf8'),raw)
    assert.equal((await decode(raw)).tick,48)
  }finally{await v?.close(false);await rm(folder,{recursive:true,force:true})}
})

import {Room} from '../../host/large/room.mjs'
import {page} from '../large/input-page.mjs'
for(const seat of [0,1])test('Training menu learns and equips on seat '+seat,async()=>{
  const w=sharedGame(1,128),h=w.heroes[seat?3:0]
  // Isolated level-two fixture, distinct from the ordinary movement journeys.
  Object.assign(h,{level:2,points:1})
  const room=new Room(w),ui=page(room,seat)
  let buttons=[]
  ui.el('kit').replaceChildren=(...items)=>buttons=items
  await ui.start()
  for(const [label,cmd] of [['Learn lance','learn:wob.base:lance'],['lance → 1','slot:0:wob.base:lance']]){
    const button=buttons.find(b=>b.textContent===label)
    assert.ok(button,label)
    button.onclick()
    const {order}=await ui.poll()
    assert.equal(order.cmd,cmd)
    assert.ok(room.step((w.tick+1)*100))
    await ui.poll()
  }
  assert.equal(h.build.slots[0],'wob.base:lance')
  assert.equal(h.points,0)
})
