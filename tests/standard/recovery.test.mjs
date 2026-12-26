import {test} from 'node:test'
import assert from 'node:assert/strict'
import {prepareFrontier} from '../../src/frontier.ts'
import {player,trial,tick} from '../../src/engine.ts'
import {arrive} from '../../src/exploration.ts'
import {MemoryStore} from '../../src/persistence/database.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import {probe} from '../../src/persistence/vault.ts'

for(const scenario of ['expedition','projectile','duel','lair'])test('G5 interrupted Standard checkpoint · '+scenario,async()=>{
  const draft=prepareFrontier(1,128,'Rowan',0,0)
  while(!draft.stage.slice()){}
  const w=draft.finish(),h=player(w),[vale,r]=w.regions
  // Combat arrangements are controlled fixtures. Arden chooses his own trip.
  if(scenario==='expedition'){
    while(!w.heroes[3].trip&&w.tick<2000)tick(w)
    assert.ok(w.heroes[3].trip)
  }else if(scenario==='projectile'){
    Object.assign(h,{x:14,y:8,regionId:r.id})
    arrive(w,h)
    Object.assign(r.beasts[0],{x:19,y:8})
    tick(w,{prey:0,attack:true})
    assert.ok(r.bolts.some(b=>b.owner===h.id))
  }else if(scenario==='duel'){
    for(const a of [h,w.heroes[1]]){
      Object.assign(a,{level:3,points:2,faction:0})
      assert.ok(trial(w,a))
    }
    assert.equal(w.duels.length,1)
  }else{
    const boss=vale.beasts.find(b=>b.boss)
    Object.assign(boss,{hp:0,spawn:1})
    Object.assign(vale.beasts[0],{x:boss.x,y:boss.y,move:4})
  }
  const db=new MemoryStore()
  let interrupt=false
  const files=await probe(db,phase=>{
    if(interrupt&&phase==='verify:before')throw Error('closed before verification')
  })
  const raw=await encode(w),writer=await (await files.preview(raw)).confirm()
  await writer.save(w)
  const twin=await decode(raw)
  tick(twin)
  interrupt=true
  await assert.rejects(writer.save(twin),/closed before verification/)
  assert.equal([...db.rows.keys()].filter(k=>k.includes('/root/')).length,2)
  const reopened=await probe(db),restored=(await reopened.read(writer.id)).world
  assert.equal(await encode(restored),raw)
  for(let i=0;i<80;i++){
    const input={attack:i%2===0}
    assert.deepEqual(tick(restored,input),tick(w,input))
    assert.equal(JSON.stringify(restored)===JSON.stringify(w),true)
  }
  assert.equal(await encode(restored),await encode(w))
})
