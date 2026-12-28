import assert from 'node:assert/strict'
import {engine,fixture,advance,spells} from './stage.mjs'
const m=await engine()
async function exercise(label,w,setup,steps,min){
  const db=new m.MemoryStore(),v=new m.Vault(db),raw=await m.encode(w)
  const create=async()=>await(await v.preview(raw)).confirm()
  const writer=await create(),copy=await create()
  await setup(writer)
  const previous=writer.raw,target=await m.encode(w)
  const ref=await m.encode(advance(m,await m.decode(target),w.tick+steps))
  const phases=[],transactions=[]
  async function attempt(type,index){
    const fork=new m.MemoryStore()
    fork.rows=new Map(db.rows)
    const vault=new m.Vault(fork),a=await vault.takeover(writer.id)
    let error,at,count=0
    const hook=(kind,list)=>name=>{
      if(!type)list.push(name)
      else if(type===kind&&count++===index){at=name;throw Error('interrupted')}
    }
    vault.hook=hook('phase',phases)
    fork.fault=hook('transaction',transactions)
    try{await a.save(w)}catch(e){error=e}
    if(type)assert(at)
    if(error)assert(at)
    fork.fault=undefined
    const cold=new m.Vault(fork),latest=await cold.read(a.id)
    const published=latest.raw===target
    assert(published||latest.raw===previous)
    assert.equal((await cold.read(copy.id)).raw,raw)
    if(!published)await(await cold.takeover(a.id)).save(w)
    const restored=await cold.read(a.id)
    assert.equal(restored.raw,target)
    assert.equal(await m.encode(advance(m,restored.world,w.tick+steps)),ref)
    console.log(JSON.stringify({label,type,index,at,published,refused:!!error}))
  }
  await attempt(null,-1)
  assert(phases.length+transactions.length>=min)
  for(const i of phases.keys())await attempt('phase',i)
  for(const i of transactions.keys())await attempt('transaction',i)
}
for(const spell of spells)for(const t of [24,25,26]){
  const w=await fixture(m,spell)
  await exercise(spell+t,w,()=>advance(m,w,t),60,86)
}
for(const race of [0,1]){
  const w=m.start(race)
  w.heroes[0].ore=8
  await exercise('forge'+race,w,async a=>{
    m.tick(w)
    await a.save(w)
    assert(m.command(w,w.heroes[0],'forge:0'))
    m.tick(w,{burst:true,aim:{dir:1}})
    assert(w.heroes[0].soul.pending&&w.heroes[0].reinforcement===1&&w.heroes[0].ore===5)
  },300,108)
}
