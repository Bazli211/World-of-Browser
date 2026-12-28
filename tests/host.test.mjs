import {legacy as asOld,historical} from './forge/compare.mjs'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'
import {createWorld,install,switchHero,trial,tick} from '../src/engine.ts'
import {mkdirSync,readdirSync,mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {room} from '../host/server.mjs'
import {decode} from '../src/storage.ts'
import {player} from '../src/engine.ts'
import {bundled} from '../src/regions.ts'
const packet={protocol:'wob-coop-1',content:'wob.base@1+wob.ember@1+world@4',action:{}}
test('two invited clients share authoritative movement, reconnect and load separate server storage',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wob-room-')),file=join(dir,'game.wob.json')
  const game=room({file}),{server,seats,step}=game
  t.after(()=>{server.close();rmSync(dir,{recursive:true,force:true})})
  server.listen(0,'127.0.0.1');await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  const send=(i,extra={},site=origin)=>fetch(origin+'/sync',{method:'POST',body:JSON.stringify({...packet,...extra}),
    headers:{origin:site,authorization:'Bearer '+seats[i]?.token,'content-type':'application/json'}})
  const view=async(i,body)=>decode(await (await send(i,body)).text())
  assert.match(await (await fetch(origin)).text(),/window.wobSession=/)
  assert.equal((await send(2)).status,401)
  assert.equal((await send(1,{},'https://invalid.example')).status,403)
  for(const extra of [{protocol:'future'},{content:'missing'}])assert.equal((await send(1,extra)).status,409)
  for(const extra of [{hero:1},{action:{xp:1}},{action:{dx:2}},{action:{travel:'other'}},{command:'import'},{action:{goal:{x:2,y:-1}}}])assert.equal((await send(1,extra)).status,400)
  const a=await view(0,{action:{dx:1},command:'contract'}),b=await view(1,{action:{dx:-1}})
  assert.equal(player(a).id,1);assert.equal(player(b).id,4)
  step()
  const host=await view(0),friend=await view(1)
  assert.equal(host.worldId,friend.worldId);assert.equal(host.tick,friend.tick)
  assert.equal(player(host).x,player(a).x+1)
  assert.equal(player(friend).x,player(b).x-1)
  assert.equal(host.heroes[3].x,player(friend).x)
  assert.ok(player(host).contract);assert.equal(player(friend).contract,null)
  for(let i=0;i<30;i++){await send(1,{action:{travel:bundled.region.id}});step()}
  const after=await view(1)
  assert.equal(player(after).regionId,bundled.region.id)
  game.persist()
  const saved=decode(readFileSync(file,'utf8'))
  assert.equal(saved.tick,after.tick);assert.equal(saved.heroes[3].regionId,bundled.region.id)
  const restarted=room({file})
  assert.notEqual(restarted.seats[1].token,seats[1].token)
})
test('a burst survives empty polls, stale retries, and malformed sequences',async t=>{
  const game=room(),{server,seats,step}=game
  t.after(()=>server.close())
  server.listen(0,'127.0.0.1');await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  const post=async(extra={},seat=0,old=false)=>{
    const res=await fetch(origin+'/sync',{method:'POST',body:JSON.stringify({...packet,protocol:old?packet.protocol:'wob-coop-2',...extra}),
      headers:{origin,authorization:'Bearer '+seats[seat].token,'content-type':'application/json'}})
    return {status:res.status,ack:Number(res.headers.get('X-Wob-Ack')),w:res.ok?decode(await res.text()):undefined}
  }
  await post({action:{burst:true}},1,true)
  await post({},1,true)
  const cast={seq:1,command:'burst'}
  assert.equal((await post(cast)).ack,0)
  assert.equal((await post(cast)).ack,0)
  assert.equal((await post({seq:1,command:'guard'})).status,409)
  assert.equal((await post({seq:2,command:'guard'})).status,409)
  await post({})
  step()
  const snapshot=await post(cast)
  assert.equal(snapshot.ack,1)
  assert.equal(player(snapshot.w).burst,61)
  assert.equal(snapshot.w.heroes[3].burst,61)
  assert.equal((await post({},1)).ack,0)
  for(let i=0;i<65;i++)step()
  await post(cast);step()
  assert.equal(player((await post()).w).burst,61)
  // A fresh character lacks points. A declined action is still processed once.
  await post({seq:2,command:'guard'});step()
  assert.equal((await post()).ack,2)
  assert.equal((await post({command:'buy'})).status,400)
  assert.equal((await post({seq:0,command:'buy'})).status,400)
})
test('hosted client retries a lost response across reload without spending a skill point twice',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wob-retry-')),file=join(dir,'game.wob.json')
  const world=createWorld(2026,'Rowan',0,0)
  install(world,bundled)
  switchHero(world,{name:'Mira',race:1,affinity:1},'auto')
  switchHero(world,{id:1},'auto')
  Object.assign(player(world),{level:3,points:2})
  writeFileSync(file,JSON.stringify(world))
  const {server,seats,step}=room({file})
  t.after(()=>{server.close();rmSync(dir,{recursive:true,force:true})})
  server.listen(0,'127.0.0.1');await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  const script=readFileSync(new URL('../host/client.js',import.meta.url),'utf8')
  const store=new Map(),sent=[],received=[],errors=[]
  const sessionStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
  let lose=false
  async function connect(hash){
    const window={},location={hash},history={replaceState(){}}
    const callbacks=[]
    const scheduled=Promise.withResolvers()
    const timed=cb=>{callbacks.push(cb);scheduled.resolve()}
    const send=async(path,params)=>{
      const msg=JSON.parse(params.body)
      if(msg.command)sent.push([msg.seq,msg.command])
      const response=await fetch(origin+path,{...params,headers:{...params.headers,origin}})
      step()
      if(lose){
        lose=false
        await response.text()
        throw Error('Lost response')
      }
      return response
    }
    runInNewContext(script,{window,history,location,sessionStorage,AbortSignal,setTimeout:timed,fetch:send})
    window.wobSession.start(raw=>received.push(decode(raw)),msg=>errors.push(msg))
    await scheduled.promise
    return {client:window.wobSession,poll:()=>callbacks.shift()()}
  }
  const tab=await connect('#'+seats[0].token)
  tab.client.command('guard');tab.client.command('power')
  tab.client.input({dx:1});tab.client.input({})
  lose=true;await tab.poll()
  assert.equal(errors.length,1)
  const reconnect=await connect('')
  assert.equal(player(received.at(-1)).guard,1)
  await reconnect.poll();await reconnect.poll()
  const h=player(received.at(-1))
  assert.equal(h.points,0);assert.equal(h.guard,1);assert.equal(h.power,1)
  assert.deepEqual(sent,[[1,'guard'],[1,'guard'],[2,'power'],[2,'power']])
  assert.equal(store.get('commands'),'[]')
})

test('the server validates each seat’s ranks, costs, loadout and casts, including retries',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wob-skills-')),file=join(dir,'game.wob.json')
  const world=createWorld(2026,'Sora',0,0)
  install(world,bundled)
  switchHero(world,{name:'Lily',race:1,affinity:2},'auto')
  Object.assign(player(world),{level:3,points:2})
  switchHero(world,{id:1},'auto')
  writeFileSync(file,JSON.stringify(world))
  const {server,seats,step,persist}=room({file})
  t.after(()=>{server.close();rmSync(dir,{recursive:true,force:true})})
  server.listen(0,'127.0.0.1');await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  const post=(seat,extra)=>fetch(origin+'/sync',{method:'POST',body:JSON.stringify({...packet,protocol:'wob-coop-2',...extra}),
    headers:{origin,authorization:'Bearer '+seats[seat].token,'content-type':'application/json'}})
  const view=async()=>player(decode(await (await post(1,{})).text()))
  for(const extra of [{action:{slot:0}},{seq:1,command:'cast:3'},{seq:1,command:'slot:1:wob.base:block',points:99},
    {seq:1,command:'learn:wob.base:wave',rank:3},{command:'cast:0',protocol:'wob-coop-1'}])
    assert.equal((await post(1,extra)).status,400)
  let seq=0
  for(const command of ['learn:wob.base:veil','slot:0:wob.base:block','cast:0','learn:wob.base:block','slot:0:wob.base:block','cast:0']){
    seq++
    for(let i=0;i<2;i++)assert.equal((await post(1,{seq,command})).status,200)
    step()
    const h=await view()
    assert.equal(h.points,seq<4?2:1)
    if(seq<6)assert.equal(h.build.block,0)
  }
  const h=await view()
  assert.equal(h.build.block,18)
  for(const command of ['slot:0:','slot:1:wob.base:block','cast:1']){
    await post(1,{seq:++seq,command});step()
  }
  assert.equal((await view()).build.block,h.build.block)
  await post(0,{seq:1,command:'learn:wob.base:block'});step()
  persist()
  const saved=decode(readFileSync(file,'utf8'))
  assert.deepEqual(player(saved).build.ranks,{})
  assert.equal(saved.heroes[3].build.ready['wob.base:block'],44)
})

test('both hosted seats get 90 seconds after taking or defending a crown, NPCs get 30',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wob-crowns-')),file=join(dir,'world.json')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for(const defending of [false,true])for(const playersWin of [true,false]){
    const w=createWorld(7,'Rowan',0,0)
    install(w,bundled)
    switchHero(w,{name:'Mira',race:1,affinity:0},'auto')
    switchHero(w,{id:1},'auto')
    for(const h of w.heroes)Object.assign(h,{race:0,affinity:0,level:3,points:2})
    const [host,first,second,guest]=w.heroes
    for(const [human,npc] of [[host,first],[guest,second]]){
      assert.ok(trial(w,defending?human:npc))
      assert.equal((defending?human:npc).trial,300,'vacant crowns keep their existing timer')
      assert.ok(trial(w,defending?npc:human))
      // Both trials end on the first hosted tick. No controller input can change the result.
      const duel=w.duels.at(-1)
      duel.age=239
      duel.fighters.find(f=>f.id===(playersWin?npc:human).id).hp=1
    }
    writeFileSync(file,JSON.stringify(w))
    const game=room({file}),{server,seats}=game
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    try{
      const origin='http://127.0.0.1:'+server.address().port
      for(const seat of seats){
        const response=await fetch(origin+'/sync',{method:'POST',
          headers:{origin,authorization:'Bearer '+seat.token,'content-type':'application/json'},
          body:JSON.stringify({...packet,protocol:'wob-coop-2'})})
        assert.equal(response.status,200)
        assert.equal(player(decode(await response.text())).id,seat.id)
      }
      game.step();game.persist()
      const saved=decode(readFileSync(file,'utf8'))
      assert.deepEqual(saved.crowns,playersWin?[1,4]:[2,3])
      assert.equal(saved.duels.length,0)
      assert.equal(saved.heroes[3].mode,'auto','guest storage format must stay compatible')
      const timers=saved.heroes.map(h=>h.trial-saved.tick)
      assert.deepEqual(timers,playersWin?[900,300,300,900]:[300,300,300,300])
    }finally{server.close()}
  }
})

test('idle guest is never an NPC and the hosted room admits two permanent captains on restart',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wob-captains-')),file=join(dir,'world.json')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const w=createWorld(7,'Rowan',0,0)
  install(w,bundled)
  switchHero(w,{name:'Mira',race:1,affinity:1},'auto')
  switchHero(w,{id:1},'auto')
  const {civ,...old}=asOld(w)
  const raw=JSON.stringify({...old,v:2})
  writeFileSync(file,raw)
  const g=room({file})
  for(let i=0;i<2400;i++){g.seats[0].last=Date.now();g.step()}
  g.persist()
  assert.equal(readFileSync(file+'.pre-v3','utf8'),raw)
  const saved=decode(readFileSync(file,'utf8'))
  assert.deepEqual(saved.heroes[3],w.heroes[3])
  assert.deepEqual(saved.heroes[0],w.heroes[0])
  assert.equal(saved.heroes.length,6)
  assert.deepEqual(room({file}).seats.map(s=>s.id),[1,4])
  saved.heroes[4].owned=true;saved.civ.members[4].origin=-1
  writeFileSync(file,JSON.stringify(saved))
  assert.throws(()=>room({file}))
})
test('a real petition reconnects and restarts on a single timeline for both seats',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wob-politics-')),file=join(dir,'room.json')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const w=createWorld(1,'Rowan',0,0),guest=new Map([[4,{}]])
  install(w,bundled)
  switchHero(w,{name:'Mira',race:1,affinity:1},'auto');switchHero(w,{id:1},'auto')
  while(!w.civ.crises.length&&w.tick<30000)tick(w,{},guest)
  assert.equal(w.civ.crises[0].phase,'petition')
  assert.equal(w.heroes.length,6)
  writeFileSync(file,JSON.stringify(w))
  for(const steps of [1,1800]){
    const g=room({file}),s=g.server
    s.listen(0,'127.0.0.1');await once(s,'listening')
    try{
      const origin='http://127.0.0.1:'+s.address().port
      async function check(){
        for(const seat of g.seats){
          const r=await fetch(origin+'/sync',{method:'POST',headers:{origin,authorization:'Bearer '+seat.token,'content-type':'application/json'},body:JSON.stringify(packet)})
          const view=decode(await r.text())
          assert.equal(player(view).id,seat.id)
          view.heroes[0].mode='active';view.heroes[3].mode='auto'
          assert.deepEqual(view,w)
        }
      }
      await check()
      for(let i=0;i<steps;i++){g.seats[1].last=Date.now();g.step();tick(w,{},guest)}
      await check();g.persist()
      assert.deepEqual(decode(readFileSync(file,'utf8')),w)
    }finally{s.close()}
  }
})

import {request} from 'node:http'
import {gunzipSync} from 'node:zlib'
test('gzip and identity deliver the same authoritative bytes and never consume a rejected command',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wob-compression-')),file=join(dir,'room.json')
  const w=createWorld(7,'Rowan',0,0),guest=new Map([[4,{}]])
  install(w,bundled)
  switchHero(w,{name:'Mira',race:1,affinity:1},'auto');switchHero(w,{id:1},'auto')
  for(let i=0;i<12000;i++)tick(w,{},guest)
  writeFileSync(file,JSON.stringify(w))
  const game=room({file}),s=game.server
  t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true})})
  s.listen(0,'127.0.0.1');await once(s,'listening')
  const origin='http://127.0.0.1:'+s.address().port
  function wire(seat,format,extra={}){
    const body=JSON.stringify({...packet,protocol:'wob-coop-2',...extra})
    return new Promise((resolve,reject)=>{
      const req=request(origin+'/sync',{method:'POST',headers:{
        origin,authorization:'Bearer '+seat.token,'content-type':'application/json',
        'content-length':Buffer.byteLength(body),...(format?{'accept-encoding':format}:{})}},res=>{
        const chunks=[]
        res.on('data',chunk=>chunks.push(chunk));res.on('error',reject)
        res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}))
      })
      req.on('error',reject);req.end(body)
    })
  }
  let raw=0,compressed=0
  for(const seat of game.seats){
    const plain=await wire(seat),zip=await wire(seat,'br, GZip;q=0.8')
    assert.equal(zip.status,200);assert.equal(zip.headers.vary,'Accept-Encoding')
    assert.equal(zip.headers['content-encoding'],'gzip')
    assert.deepEqual(gunzipSync(zip.body),plain.body)
    assert.equal(player(decode(plain.body.toString())).id,seat.id)
    for(const format of ['gzip;q=0, *;q=1','identity, gzip;q=0.5','deflate']){
      assert.deepEqual((await wire(seat,format)).body,plain.body)
    }
    raw+=plain.body.length;compressed+=zip.body.length
    const refused=await wire(seat,'*;q=0',{seq:1,command:'contract'})
    assert.equal(refused.status,406);assert.equal(seat.queue.length,0)
  }
  assert.ok(compressed<raw/2)
  console.log('Two seat snapshot bytes',raw,'gzip',compressed)
})

const previousRoom=readFileSync(new URL('./fixtures/room-051.json',import.meta.url),'utf8')
function upgradeRoom(t){
  const dir=mkdtempSync(join(tmpdir(),'wob-upgrade-')),file=join(dir,'room.wob.json')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  writeFileSync(file,previousRoom)
  const game=room({file})
  game.seats[0].last=Date.now()
  game.step()
  return {game,dir,file,backup:file+'.pre-civ3'}
}
test('the first political upgrade preserves exact bytes, and a normal restart never rewrites the backup',t=>{
  const {game,dir,file,backup}=upgradeRoom(t)
  assert.deepEqual(readdirSync(dir),['room.wob.json'])
  game.persist()
  assert.equal(readFileSync(backup,'utf8'),previousRoom)
  assert.equal(JSON.parse(readFileSync(file,'utf8')).civ.v,3)
  const again=room({file})
  again.seats[1].last=Date.now();again.step();again.persist()
  assert.equal(decode(readFileSync(file,'utf8')).tick,1802)
  assert.equal(readFileSync(backup,'utf8'),previousRoom)
})
test('an interrupted hosted upgrade rechecks the original and backup before a retry',t=>{
  const {game,file,backup}=upgradeRoom(t)
  mkdirSync(file+'.tmp')
  assert.throws(()=>game.persist())
  assert.equal(readFileSync(file,'utf8'),previousRoom)
  assert.equal(readFileSync(backup,'utf8'),previousRoom)
  rmSync(file+'.tmp',{recursive:true})
  writeFileSync(backup,'different')
  assert.throws(()=>game.persist(),/Conflicting/)
  assert.equal(readFileSync(backup,'utf8'),'different')
  assert.equal(readFileSync(file,'utf8'),previousRoom)
  writeFileSync(backup,previousRoom)
  const retry=room({file})
  retry.seats[0].last=Date.now();retry.step();retry.persist()
  assert.equal(readFileSync(backup,'utf8'),previousRoom)
  assert.equal(decode(readFileSync(file,'utf8')).tick,1801)
})
test('a changed source or a different same-ID rollback file cannot be replaced',t=>{
  const {game,file,backup}=upgradeRoom(t)
  const other=previousRoom.replace('Rowan','Ronan')
  writeFileSync(file,other)
  assert.throws(()=>game.persist(),/Room changed/)
  assert.equal(readFileSync(file,'utf8'),other)
  writeFileSync(file,previousRoom);writeFileSync(backup,other)
  assert.throws(()=>game.persist(),/Conflicting/)
  assert.equal(readFileSync(backup,'utf8'),other)
  assert.equal(readFileSync(file,'utf8'),previousRoom)
})
