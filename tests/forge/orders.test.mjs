import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {once} from 'node:events'
import {room} from '../../host/server.mjs'
import {Room,manifest} from '../../host/large/room.mjs'
import {openVault} from '../../host/large/vault.mjs'
import {client} from '../large/client.mjs'
import {engine} from './control.mjs'
const old=await engine(process.env.WOB_ACCEPTED||'.accepted'),current=await engine('.')
const read=p=>readFileSync(p,'utf8')
function temp(t){
  const dir=mkdtempSync(join(tmpdir(),'wob-orders-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
function create(){
  const d=current.prepareFrontier(301,128,'Rowan',0,0,true)
  while(!d.stage.slice()){}
  const w=d.finish()
  w.heroes[0].ore=w.heroes[3].ore=9
  return w
}
const ledger=w=>[0,3].map(i=>[w.heroes[i].reinforcement,w.heroes[i].ore])
const order=(c,seq=1,r=0)=>({order:{seq,rev:c.state.rev,ctx:c.state.view.ctx,cmd:'forge:'+r}})
test('Classic real HTTP, concurrent controllers, dropped receipts, replay and cold read',async t=>{
  const dir=temp(t),file=join(dir,'room.json'),w=old.createWorld(21,'Rowan',0,0)
  old.install(w,old.bundled)
  old.switchHero(w,{name:'Mira',race:1,affinity:1},'auto')
  old.switchHero(w,{id:1},'auto')
  w.heroes[0].ore=w.heroes[3].ore=9
  const raw=JSON.stringify(w)
  writeFileSync(file,raw)
  const g=room({file})
  g.server.listen(0,'127.0.0.1')
  await once(g.server,'listening')
  t.after(()=>g.server.close())
  const origin='http://127.0.0.1:'+g.server.address().port
  const send=async(i,extra={},code=200)=>{
    const result=await fetch(origin+'/sync',{method:'POST',headers:{origin,authorization:'Bearer '+g.seats[i].token,
      'content-type':'application/json'},body:JSON.stringify({protocol:'wob-coop-2',content:'wob.base@1+wob.ember@1+world@4',action:{},...extra})})
    assert.equal(result.status,code)
    const body=await result.text()
    if(code===200)return [Number(result.headers.get('X-Wob-Ack')),ledger(current.storage.decode(body))]
  }
  await send(0,{content:'wob.base@1+wob.ember@1'},409)
  for(const i of [0,1])await send(i)
  const first={seq:1,command:'forge:0'}
  await send(0,{...first,cost:0},400)
  await send(0,{...first,command:'forge'},400)
  await Promise.all([send(0,first),send(1,first)])
  g.step()
  for(const i of [0,1]){
    assert.deepEqual(await send(i,first),[1,[[1,6],[1,6]]])
    await send(i,{...first,seq:2})
  }
  g.step()
  assert.deepEqual(await send(1),[2,[[1,6],[1,6]]])
  await send(1,{seq:3,command:'forge:1'})
  g.step();g.persist()
  assert.deepEqual(await send(1),[3,[[1,6],[2,3]]])
  assert.equal(read(file+'.pre-v4'),raw)
  assert.deepEqual(ledger(current.storage.decode(read(file))),[[1,6],[2,3]])
  const reopened=room({file})
  assert(reopened.seats.every((s,i)=>s.token!==g.seats[i].token&&!s.ack&&!s.queue.length))
  const back=join(dir,'prior.json')
  writeFileSync(back,read(file+'.pre-v4'))
  const {room:restore}=await import(pathToFileURL(resolve(process.env.WOB_ACCEPTED||'.accepted','host/server.mjs')))
  assert.equal(restore({file:back}).seats.length,2)
  assert.equal(read(back),raw)
})
for(const standard of [false,true])test('Projected quotes, duplicate delivery, stale revision and independent buyers · '+standard,()=>{
  const w=create(),v=new Room(w,undefined,standard)
  const pair=[0,1].map(i=>client(v,i))
  for(const c of pair){
    const view=c.poll(0).view
    assert.deepEqual(view.self.workshop,{rank:0,cost:3,reason:''})
    assert(Object.values(view.entities).every(o=>!('workshop' in o)&&!('ore' in o)))
    const invalid=order(c)
    invalid.order.price=0
    assert.throws(()=>c.send(1,invalid))
    c.send(2,order(c))
  }
  assert(v.step(3))
  assert.deepEqual(ledger(w),[[1,6],[1,6]])
  for(const c of pair){
    const got=c.poll(4,order(c))
    assert.equal(got.outcome.status,'applied')
    assert.equal(got.view.self.workshop.rank,1)
    c.poll(5,order(c,2))
  }
  assert(v.step(6))
  for(const c of pair)assert.equal(c.poll(7).outcome.status,'rejected')
  const b=pair[1]
  b.poll(8,order(b,3,1))
  v.step(9)
  assert.equal(b.poll(10,{rev:0}).view.self.workshop.rank,2)
  assert.deepEqual(ledger(w),[[1,6],[2,3]])
  console.log('ORDER',JSON.stringify({standard,tick:w.tick,ledger:ledger(w),receipts:v.seats.map(s=>s.history.map(x=>x.result))}))
})
test('Live checks after a camp exit, controller change, trial or sale invalidate the queued order',()=>{
  for(const reason of ['camp','owner','trial','sale']){
    const w=create(),h=w.heroes[3],v=new Room(w,undefined,true),c=client(v,1)
    assert.throws(()=>v.exchange(v.seats[1],{join:'',manifest,protocol:'wob-coop-5'}))
    h.ore=3
    c.poll(0);c.send(1,order(c))
    if(reason==='camp')h.x+=3
    if(reason==='sale')assert(current.command(w,h,'sell'))
    if(reason==='trial'){
      const rival=w.heroes[1]
      for(const a of [rival,h]){a.level=4;a.points=3;assert(current.trial(w,a))}
      assert(current.duelFor(w,h))
    }
    if(reason==='owner')client(v,1,2,c.control)
    assert(v.step(3))
    assert.equal(v.seats[1].history[0].result.status,'rejected')
    assert.deepEqual(ledger(w)[1],[0,reason==='sale'?2:3])
  }
})
test('Actual process stops on both sides of a paid checkpoint',async t=>{
  const root=temp(t)
  for(const stage of ['captured','written','flushed','verified','published','confirmed']){
    const path=join(root,stage)
    await (await openVault(path,{create,standard:true})).close(false)
    const child=spawnSync(process.execPath,['tests/forge/cut.mjs',path,stage],{timeout:15000})
    assert.equal(child.signal,'SIGKILL',String(child.stderr))
    const v=await openVault(path,{standard:true})
    try{
      const rank=Number(['published','confirmed'].includes(stage))
      assert.deepEqual(ledger(v.room.w),[[0,9],[rank,9-rank*3]])
      const b=client(v.room,1)
      assert.equal(b.poll(0).view.self.workshop.rank,rank)
      assert.equal(v.room.durable,rank)
      console.log('FORGE_REOPEN',stage,rank,ledger(v.room.w))
    }finally{await v.close(false)}
  }
})
