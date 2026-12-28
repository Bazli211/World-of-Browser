import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp,rm,readFile,readdir,cp} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {engine,fixture,spells,hash} from './stage.mjs'
import {hosted} from './room-stage.mjs'
import {Room} from '../../host/large/room.mjs'
import {client} from '../large/client.mjs'
const base=await engine(process.argv[2]||'.f06')
const old=await import(pathToFileURL(resolve(process.argv[2]||'.f06','host/large/vault.mjs')))
const root=await mkdtemp(join(tmpdir(),'hosted-ember-')),m=await engine()
const settings={standard:true,strict:true}
async function child(folder,run,point=''){
  const p=fork(new URL('worker.mjs',import.meta.url),[folder,point])
  const exit=once(p,'exit')
  const next=async()=>Promise.race([once(p,'message').then(([data])=>data),exit.then(([code,sig])=>{
    assert(point&&sig==='SIGKILL','host exited '+code+' '+sig)
    return 'interrupted'
  })])
  const cmd=(cmd,n)=>{const result=next();p.send({cmd,n});return result}
  try{
    const initial=await next()
    const {origin,protocol,manifest,keys}=initial
    assert.equal(protocol,'wob-coop-7')
    async function joinSeat(i){
      const send=async msg=>{
        const r=await fetch(origin+'/sync',{method:'POST',headers:{origin,authorization:'Bearer '+keys[i],'content-type':'application/json'},
          body:JSON.stringify({protocol,manifest,...msg})})
        assert.equal(r.status,200)
        const text=await r.text()
        assert(!text.includes('latePulse'))
        return JSON.parse(text)
      }
      const {binding,control,id,ack}=await send({join:''})
      assert.equal(id,[1,4][i])
      assert.equal(ack,initial.receipts[i].ack)
      let rev=0
      async function poll(order){
        const packet=await send({binding,control,rev,cursor:0,part:'',index:0,input:null,order})
        rev=packet.r
        return packet
      }
      const first=await poll(null)
      assert(first.v.self.soul)
      return {poll,order:{seq:1,ctx:first.v.ctx,rev:first.r,cmd:'burst@1'}}
    }
    await run(cmd,joinSeat,initial)
    if(!point)p.send({cmd:'stop'})
    const [code,sig]=await exit
    if(point)assert.equal(sig,'SIGKILL')
    else assert.equal(code,0)
  }finally{if(p.exitCode===null&&!p.signalCode)p.kill('SIGKILL')}
}
async function create(folder,spell,delay){
  const w=await base.decode(await m.encode(await hosted(spell,delay)))
  const v=await old.openVault(folder,{...settings,create:()=>w})
  await v.close(false)
}
async function protectedCopy(folder){
  const clone=await mkdtemp(join(root,'copy-'))
  await cp(folder,clone,{recursive:true})
  const bytes=async()=>Promise.all((await readdir(clone)).filter(n=>n.endsWith('.json')).sort().map(async n=>hash(await readFile(join(clone,n)))))
  const before=await bytes()
  assert.equal(before.length,2)
  await assert.rejects(old.openVault(clone,settings),{name:'NotSupportedError'})
  assert.deepEqual(await bytes(),before)
}
const outcomes=new Map()
async function exercise(spell,cut,reverse,point=''){
  const folder=await mkdtemp(join(root,'room-')),delay=cut===50?24:0
  await create(folder,spell,delay)
  let latest,previous,orders,end
  await child(folder,async(cmd,joinSeat,initial)=>{
    const seats=[await joinSeat(0),await joinSeat(1)]
    previous=initial
    orders=seats.map(x=>x.order)
    await cmd('step',23+delay)
    for(const s of seats)await s.poll(s.order)
    const live=await cmd('step',cut)
    for(const s of seats)await s.poll(s.order) // discard both confirmations
    latest=await cmd(delay?'scheduled':'save')
    if(point){assert.equal(latest,'interrupted');return}
    assert.equal(latest.body,live.body)
    assert.equal(latest.durable,cut)
    assert(latest.receipts.every(x=>x.ack===1&&x.history[0].result.status==='applied'))
    const path=join(folder,'portable')
    await cmd('export',path)
    assert.equal(await readFile(path,'utf8'),latest.body)
    end=await cmd('step',27+delay)
  },point)
  if(!point)await protectedCopy(folder)
  await child(folder,async(cmd,joinSeat,initial)=>{
    if(point==='verified')assert.equal(initial.body,previous.body)
    else{
      if(!point)assert.deepEqual([initial.body,initial.receipts],[latest.body,latest.receipts])
      assert.equal(initial.durable,cut)
    }
    for(const i of reverse?[1,0]:[0,1]){
      const seat=await joinSeat(i)
      if(point!=='verified')assert.equal((await seat.poll(orders[i])).o.status,'applied')
      else{
        await cmd('step',23)
        await seat.poll(orders[i])
      }
    }
    const paid=await cmd('step',cut)
    const w=await m.decode(paid.body),h=w.heroes[5]
    assert.equal(h.soul.pending.latePulse,'6.1.0')
    assert.equal(h.soul.channel,58)
    assert([0,3].every(i=>w.heroes[i].regionId===w.regions[1].id))
    const final=await cmd('step',27+delay)
    const u=await m.decode(final.body)
    assert.equal(u.heroes[5].soul.channel,61)
    assert([0,3].every(i=>u.heroes[i].soul.seq===1))
    assert(final.receipts.every(r=>r.ack===1&&r.history.length===1))
    if(end)assert.deepEqual([end.body,end.receipts],[final.body,final.receipts])
    const key=spell+delay
    if(outcomes.has(key))assert.equal(hash(final.body),outcomes.get(key))
    outcomes.set(key,hash(final.body))
    if(!point)await cmd('save')
    console.log(JSON.stringify({spell,cut,reverse,point,restored:initial.durable,clocks:w.regions.map(r=>r.clock),
      seats:[0,3].map(i=>w.heroes[i].regionId),channel:h.soul.channel,ack:final.receipts.map(r=>r.ack),final:hash(final.body)}))
  })
  if(!point)await protectedCopy(folder) // Older of the two generations now carries the marker.
}
try{
  for(const spell of spells){
    for(const t of [24,25,26])for(const reverse of [true,false])await exercise(spell,t,reverse)
    await exercise(spell,50,true)
    for(const point of ['verified','published'])await exercise(spell,24,true,point)
    const w=await fixture(m,spell,24)
    assert(m.switchHero(w,{id:1},'auto'))
    const room=new Room(w,undefined,true)
    const view=client(room,0).poll(0).view
    assert(!JSON.stringify(view).includes('latePulse'))
    assert.equal(view.self.soul.channel,58)
    assert.equal(w.heroes[0].soul.pending.latePulse,'1.1.0')
  }
}finally{await rm(root,{recursive:true,force:true})}
