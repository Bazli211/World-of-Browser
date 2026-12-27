import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {sharedGame} from '../../host/large/standard.mjs'
import {Room,manifest,protocol,standardProtocol} from '../../host/large/room.mjs'
import {openVault} from '../../host/large/vault.mjs'
import {client} from '../large/client.mjs'
import {page} from '../large/input-page.mjs'
import {encode} from '../../src/persistence/codec.ts'
import {command} from '../../src/engine.ts'
import {visible} from '../../host/large/pages.mjs'

test('G6 scoped signs, independent visits and earn both spells from level one',async()=>{
  const w=sharedGame(1,256),room=new Room(w,undefined,true)
  assert.equal(room.protocol,standardProtocol)
  assert.throws(()=>room.exchange(room.seats[0],{manifest,protocol,join:''}),/Incompatible/)
  const cs=[0,1].map(i=>client(room,i)),hs=[w.heroes[0],w.heroes[3]]
  const idle={dx:0,dy:0,attack:false}
  let n=0
  for(const c of cs)c.poll(0)
  function run(ticks,a=idle,b=idle,cmd){
    while(ticks--){
      const now=100*++n
      for(const [i,c] of cs.entries()){
        const {rev,view,ack}=c.state,ctx=view.ctx
        c.poll(now,{input:{n,ctx,a:i?b:a,...((i?b:a).goal?{walk:1}:{})},order:cmd?{seq:ack+1,ctx,rev,cmd}:null})
      }
      assert.ok(room.step(now))
      cs.forEach(c=>c.poll(now))
    }
  }
  const attack={...idle,attack:true}
  run(47,attack,attack)
  for(const h of hs)assert.ok(h.points===1&&h.level===2)
  for(const cmd of ['learn:wob.base:block','slot:0:wob.base:block','cast:0:wob.base:block']){
    run(1,idle,idle,cmd)
    for(const s of room.seats)assert.equal(s.history.at(-1).result.status,'applied')
  }
  const to={travel:w.regions[1].id}
  for(let t=0;t<30&&hs[1].regionId!==to.travel;t++)run(1,idle,to)
  assert.equal(hs[1].regionId,to.travel)
  const v=cs[1].state.view
  assert.ok(v.signs.length>0&&!JSON.stringify(v).includes('Sun Spire'))
  assert.deepEqual(cs[0].state.view.signs,[])
  assert.equal(v.entities.h1,undefined)
  const p=v.signs.find(x=>x.name==='Ash Camp')
  for(const sign of v.signs)assert.ok(visible(v.area,v.entities.h4,sign))
  const goal={goal:{x:p.x,y:p.y}}
  for(let t=0;t<70&&!cs[1].state.view.signs.find(x=>x.name==='Ash Camp').visited;t++)run(1,idle,goal)
  assert.ok(hs[1].notes.visited.includes('wob.frontier:ash-camp'))
  assert.ok(!hs[0].notes?.visited.includes('wob.frontier:ash-camp'))
  assert.ok(cs[1].state.view.signs.find(x=>x.name==='Ash Camp').visited)
  for(let t=0;t<70&&hs[0].regionId!==to.travel;t++)run(1,to)
  assert.equal(hs[0].regionId,hs[1].regionId)
  assert.ok(cs[0].state.view.entities.h4)
  assert.ok(!cs[0].state.view.signs.find(x=>x.name==='Ash Camp').visited)
  console.log('G6_ROOM',w.tick,hs.map(h=>h.level))
})
test('G6 mastery choice reflects the bound hero, including after selection',async()=>{
  const w=sharedGame(1,128),room=new Room(w,undefined,true),ui=page(room,0)
  const h=w.heroes[0]
  Object.assign(h,{mastery:12,level:3,points:2})
  let labels=[]
  ui.el('kit').replaceChildren=(...bs)=>labels=bs.map(b=>b.textContent)
  await ui.start()
  assert.ok(labels.includes('Ward path'))
  assert.ok(command(w,h,'ward'))
  await ui.poll()
  assert.ok(!labels.includes('Ward path')&&!labels.includes('Fury path'))
  assert.match(ui.el('path').textContent,/ward/)
})
test('G6 portable admission requires preview and explicit consent before publication',async()=>{
  const path=await mkdtemp(join(tmpdir(),'wob-preview-')),restore=join(path,'example.json')
  try{
    await writeFile(restore,await encode(sharedGame(1,128)))
    const options={standard:true,restore}
    await assert.rejects(openVault(path,options),/cancelled/)
    let preview
    const v=await openVault(path,{...options,approve:async seats=>{preview=seats;return true}})
    assert.deepEqual(preview.map(s=>[s.id,s.name]),[[1,'Rowan'],[4,'Mira']])
    assert.ok(await v.close())
  }finally{await rm(path,{recursive:true,force:true})}
})
