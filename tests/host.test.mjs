import {test} from 'node:test'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {room} from '../host/server.mjs'
import {decode} from '../src/storage.ts'
import {player} from '../src/engine.ts'
import {bundled} from '../src/regions.ts'
const packet={protocol:'wob-coop-1',content:'wob.base@1+wob.ember@1',action:{}}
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
