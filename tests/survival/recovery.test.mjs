import assert from 'node:assert/strict'
import test from 'node:test'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openVault} from '../../host/large/vault.mjs'
import {client} from '../large/client.mjs'
import {engine} from '../refund/stage.mjs'
import {reader} from '../../src/regions.ts'
const m=await engine()
const settings={standard:true,strict:true,create(){
  const w=m.start(0,true,2201)
  for(const id of [1,4,5])w.heroes[id-1].ore=9
  w.heroes[4].x+=4
  return w
}}
const order=c=>({order:{seq:1,rev:c.state.rev,ctx:c.state.view.ctx,cmd:'forge:0'}})
for(const cut of [1,2,5,6,7,8,12]){
  test('Hosted autonomous workshop, dropped receipts and guest-first reconnect at tick '+cut,async t=>{
    const folder=await mkdtemp(join(tmpdir(),'forge-'))
    let v=await openVault(folder,settings)
    t.after(async()=>{try{await v?.close(false)}finally{await rm(folder,{force:true,recursive:true})}})
    const pair=[0,1].map(i=>client(v.room,i))
    const original=pair.map(c=>{c.poll(0);return order(c)})
    for(const i of [0,1])pair[i].send(1,original[i])
    for(let n=1;n<=cut;n++)assert(v.step(n+1))
    const snapshot=await m.encode(v.room.w)
    assert(await v.save())
    await v.close(false)
    v=await openVault(folder,settings)
    assert.equal(await m.encode(v.room.w),snapshot)
    for(const i of [1,0]){
      const c=client(v.room,i)
      const got=c.poll(1,original[i])
      assert.equal(got.outcome.status,'applied')
      assert.equal(got.view.self.workshop.rank,1)
      pair[i]=c
    }
    for(let n=cut+1;n<=18;n++){
      pair[0].poll(n*100+3000)
      assert(v.step(n*100+3000))
    }
    const [a,,,b,npc]=v.room.w.heroes
    assert.deepEqual([a,b,npc].map(h=>[h.ore,h.reinforcement]),[[6,1],[6,1],[0,3]])
    assert.equal(npc.memories.filter(x=>x.includes('Spent 3 ore')).length,3)
    const file=join(folder,'test.json')
    await v.exportTo(file)
    const raw=await readFile(file,'utf8')
    assert.equal(await m.encode(await m.decode(raw)),raw)
  })
}
for(const phase of ['walk','debit'])test('Failed '+phase+' rolls back the entire tick and retries once',async()=>{
  const w=m.start(0),h=w.heroes[0],r=w.regions[0]
  h.ore=3
  if(phase==='walk')h.x+=4
  assert(m.switchHero(w,{name:'Sky',race:1,affinity:0},'auto'))
  const before=await m.encode(w),control=await m.decode(before),read=r[reader]
  r[reader]=()=>undefined
  try{assert.throws(()=>m.tick(w,{dx:1}),/unavailable/i)}
  finally{if(read)r[reader]=read;else delete r[reader]}
  assert.equal(await m.encode(w),before)
  assert.deepEqual(m.tick(w,{dx:1}),m.tick(control,{dx:1}))
  assert.equal(await m.encode(w),await m.encode(control))
  if(phase==='debit')assert.deepEqual([h.ore,h.reinforcement],[0,1])
  else assert.equal(Math.abs(h.x-9)+Math.abs(h.y-10),1)
})
