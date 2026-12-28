import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import {arden,settle} from './handoff.mjs'
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chrome} from '../large/chrome.mjs'
import {openVault} from '../../host/large/vault.mjs'
import {serve} from '../../host/large/server.mjs'
import {fixture as pairFixture} from '../encounters/paired.mjs'
import {sharedGame} from '../../host/large/standard.mjs'
import {encode} from '../../src/persistence/codec.ts'

const dir=await mkdtemp(join(tmpdir(),'wob-pair-'))
let vault,server,room,tabs
const heroes=()=>[room.w.heroes[0],room.w.heroes[3]]
async function wait(fn,label){
  for(let n=0;n<300;n++){if(await fn())return;await sleep(40)}
  throw Error('G6 timeout '+label+' at '+room.w.tick+' '+JSON.stringify(room.seats.map(s=>[s.id,s.ctx,s.ack,s.head?.cmd,s.held?.a])))
}
async function sync(){
  for(const [i,t] of tabs.entries()){
    await wait(()=>t.evaluate("el('status').textContent==='Connected' && state?.tick==="+room.w.tick+
      " && state.view.self.id==="+room.seats[i].id+" && Object.keys(state.view.pages).length<=9"),'sync '+i)
  }
}
async function start(desktop,mobile,folder='room',restore){
  const create=()=>{
    if(['edges','bridge'].includes(folder))return pairFixture(folder)
    const w=sharedGame(1,256)
    if(folder==='workshop')for(const i of [0,3])w.heroes[i].ore=5
    return w
  }
  vault=await openVault(join(dir,folder),{standard:true,restore,create,approve:async seats=>{
    assert.deepEqual(seats.map(s=>s.name),['Rowan','Arden'])
    return true
  }})
  room=vault.room;server=serve(room);server.listen(0,'127.0.0.1');await once(server,'listening')
  const link=i=>'http://127.0.0.1:'+server.address().port+'/#'+room.seats[i].token
  tabs=[await desktop(link(0)),await mobile(link(1),{mobile:true})]
  await sync()
}
async function stop(){
  for(const t of tabs??[])await t.close()
  server.close();server.closeAllConnections()
  await vault.close(false)
}
async function click(t,kind,label){
  await t.evaluate("Array.from(el('"+kind+"').children).find(b=>b.textContent.includes("+JSON.stringify(label)+")).click()")
}
const steps=(n,done=()=>false)=>{
  const now=performance.now()
  while(n--&&!done())assert.ok(room.step(now))
}
async function both(fn){await Promise.all(tabs.map(fn))}
async function order(label,cmd,drop=false){
  await both(t=>label==='forge'?t.evaluate("el('forge').click()"):label?click(t,'kit',label):t.invoke('Input.dispatchKeyEvent',{type:'keyDown',key:'1'}))
  await wait(()=>room.seats.every(s=>s.head?.cmd===cmd),cmd)
  let lost=0
  if(drop){
    const fault=(req,res)=>{
      if(req.headers.authorization!=='Bearer '+room.seats[1].token)return
      server.removeListener('request',fault);lost++
      res.end=body=>{res.write(body.subarray(0,body.length>>1));setTimeout(()=>res.destroy(),60)}
    }
    server.prependListener('request',fault)
  }
  steps(1)
  await sync()
  if(drop)assert.equal(lost,1)
  for(const s of room.seats)assert.equal(s.history.at(-1).result.status,'applied')
}
try{
  await chrome(join(dir,'desk'),desktop=>chrome(join(dir,'phone'),async mobile=>{
    await start(desktop,mobile)
    assert.deepEqual(heroes().map(h=>h.level),[1,1])
    // Real key events in two sessions. No XP or skill grants.
    for(const type of ['keyDown','keyUp']){
      const down=type==='keyDown'
      await both(t=>t.invoke('Input.dispatchKeyEvent',{type,key:' '}))
      await wait(()=>room.seats.every(s=>s.held?.a.attack===down),'attack '+down)
      if(down)steps(47)
      await sync()
    }
    assert.deepEqual(heroes().map(h=>h.points),[1,1])
    await both(t=>t.evaluate("document.querySelector('details').open=true"))
    await order('Learn block','learn:wob.base:block')
    await order('block → 1','slot:0:wob.base:block')
    await order(null,'cast:0:wob.base:block',true)
    for(const s of room.seats)assert.deepEqual(s.history.map(r=>r.seq),[1,2,3])
    const basin=room.w.regions[1].id
    async function enter(i){
      await click(tabs[i],'routes','basin')
      await wait(()=>room.seats[i].held?.a.travel===basin,'travel')
      steps(70,()=>heroes()[i].regionId===basin)
      await sync()
      assert.equal(heroes()[i].regionId,basin)
    }
    await enter(1)
    assert.equal(await tabs[0].evaluate('state.view.entities.h4===undefined'),true)
    await click(tabs[1],'routes','Ash Camp')
    await wait(()=>room.seats[1].held?.a.goal?.x===5,'camp')
    steps(70,()=>heroes()[1].notes?.visited.includes('wob.frontier:ash-camp'))
    await sync()
    assert.match(await tabs[1].evaluate("el('routes').textContent"),/✓ Ash Camp/)
    await enter(0)
    assert.ok(await tabs[0].evaluate('!!state.view.entities.h4'))
    assert.doesNotMatch(await tabs[0].evaluate("el('routes').textContent"),/✓ Ash Camp/)
    const raw=await encode(room.w)
    assert.ok(await vault.save())
    await stop();await start(desktop,mobile)
    assert.equal(await encode(room.w)===raw,true)
    for(const t of tabs)assert.equal(await t.evaluate('state.view.self.build.slots[0]'),'wob.base:block')
    assert.match(await tabs[1].evaluate("el('routes').textContent"),/✓ Ash Camp/)
    console.log('G_PAIR',JSON.stringify({tick:room.w.tick,joined:true,level:heroes().map(h=>h.level),oneLostReply:true,visits:[false,true],restart:true}))
    await stop()

    // Fresh range worlds. Verify opposite edges and one response loss per
    // browser at the same crossing. Advance only the authoritative clock.
    await start(desktop,mobile,'edges')
    for(const [i,t] of tabs.entries()){
      assert.equal(await t.evaluate("!!state.view.entities.h"+(i?1:4)),false)
      assert.equal(await t.evaluate("JSON.stringify(state.view).includes('ranges')"),false)
    }
    await stop()
    await start(desktop,mobile,'bridge')
    const basinRegion=room.w.regions[1]
    const ids=await Promise.all(tabs.map(t=>t.evaluate("Object.keys(state.view.entities).filter(k=>k.startsWith('b')).sort()")))
    assert.deepEqual(ids[0],ids[1])
    const target=basinRegion.beasts.find(b=>b.x===heroes()[0].x+4&&b.y===heroes()[0].y)
    assert(ids[0].includes('b'+target.id))
    await both(t=>t.invoke('Input.dispatchKeyEvent',{type:'keyDown',key:' '}))
    await wait(()=>room.seats.every(s=>s.held?.a.attack),'shared attack')
    const lost=new Set()
    server.prependListener('request',(req,res)=>{
      const i=room.seats.findIndex(s=>req.headers.authorization==='Bearer '+s.token)
      if(!target.spawn||i<0||lost.has(i))return
      lost.add(i)
      res.end=body=>{res.write(body.subarray(0,body.length>>1));setTimeout(()=>res.destroy(),60)}
    })
    steps(30,()=>target.spawn)
    const due=target.spawn
    assert.equal(due,basinRegion.clock+34)
    await wait(()=>room.seats.every(s=>s.gen>=2),'both lost replies')
    await both(t=>t.invoke('Input.dispatchKeyEvent',{type:'keyUp',key:' '}))
    await wait(()=>room.seats.every(s=>!s.held?.a.attack),'released attack')
    await sync()
    assert.equal(lost.size,2)
    const rewards=()=>heroes().map(h=>[h.kills,h.xp,h.gold,h.mastery])
    const paid=rewards()
    assert.equal(paid[0][0]+paid[1][0],1)
    steps(34)
    assert.equal(target.spawn,0)
    assert.deepEqual(rewards(),paid)
    await sync()
    assert(await vault.save())
    const snap=await encode(room.w)
    await stop()
    await start(desktop,mobile,'bridge')
    assert.equal(await encode(room.w),snap)
    assert.deepEqual(rewards(),paid)
    console.log('G2_BROWSER',JSON.stringify({lost:lost.size,due,paid,edges:true,restart:room.w.tick}))
    await stop()

    // Recreate the reviewed solo handoff. Only the guest browser sends the
    // route, then let the vault autosave without a compensating final save.
    const source=join(dir,'arden.json'),backup=join(dir,'back-home.json'),original=await arden()
    await writeFile(source,original)
    await start(desktop,mobile,'handoff',source)
    const home=room.w.regions[0].id
    assert.equal(heroes()[1].trip,undefined)
    assert.equal(await tabs[1].evaluate('state.view.area.id'),basin)
    await click(tabs[1],'routes','To vale')
    await wait(()=>room.seats[1].held?.a.travel===home,'Arden returns')
    const now=performance.now()
    let arrived
    for(let i=0;i<18;i++){
      assert.ok(vault.step(now))
      if(heroes()[1].regionId===home)arrived??=room.w.tick
    }
    assert.equal(arrived,286)
    await settle(room,300)
    assert.equal(room.durable,300)
    assert.ok(!room.pause)
    await sync()
    assert.equal(await tabs[1].evaluate('state.view.area.id'),home)
    await vault.exportTo(backup)
    await stop()
    await start(desktop,mobile,'handoff')
    assert.equal(room.w.tick,300)
    assert.equal(heroes()[1].name,'Arden')
    assert.equal(await tabs[1].evaluate('state.view.area.id'),home)
    assert.ok(await encode(room.w)===await readFile(backup,'utf8'))
    assert.ok(await readFile(source,'utf8')===original)
    console.log('G1_CHROME',JSON.stringify({guest:heroes()[1].name,arrived,durable:room.durable,restart:room.w.tick,region:home,exportMatches:true}))
    await stop()

    // A separate funded fixture. Submit one visible quote from each browser,
    // lose a guest reply, then read the persisted balances from two fresh tabs.
    await start(desktop,mobile,'workshop')
    await both(async t=>{
      await t.evaluate("document.querySelector('details').open=true")
      assert.match(await t.evaluate("el('quote').textContent"),/Spend 3 ore · 2 remaining/)
    })
    await order('forge','forge:0',true)
    assert(await vault.save())
    await stop()
    await start(desktop,mobile,'workshop')
    assert.equal(room.durable,1)
    await both(async t=>{
      assert.match(await t.evaluate("el('quote').textContent"),/1\/3 · 2 ore.*Need 1 more ore/)
      assert.equal(await t.evaluate("el('forge').disabled"),true)
    })
    assert.deepEqual(heroes().map(h=>[h.reinforcement,h.ore]),[[1,2],[1,2]])
    console.log('FORGE_SHARED',JSON.stringify({seats:2,ore:2,rank:1,dropped:1,durable:room.durable}))
    await stop()
  }))
}finally{
  server?.close();server?.closeAllConnections()
  await rm(dir,{recursive:true,force:true})
}
