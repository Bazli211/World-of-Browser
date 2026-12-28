import test from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtempSync,readdirSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {harness} from '../ui-harness.mjs'
import {room} from '../../host/server.mjs'
import {decode,load,slots,SAVE_LIMIT} from '../../src/storage.ts'
import {engine,sha} from '../forge/control.mjs'
import {from,paid,packet,store,prior} from './examples.mjs'
const q=JSON.stringify
const pick=(ui,file)=>{
  ui.el('import').files=[typeof file==='string'?new Blob([file]):file]
  return ui.el('import').onchange()
}

test('Rejected, cancelled or delayed Classic previews cannot replace a valid rank-zero world',async()=>{
  const first=await paid('.',0)
  for(const [reader,key] of [[prior,'blade'],['.','reinforcement']]){
    const raw=await paid(reader),pair=q(key)+':3'
    const bad=raw.replace(pair,pair+','+q(key)+':0')
    const m=new Map([[slots[0],packet(2,first)]]),db=store(m),saved=new Map(m)
    const ui=harness(m)
    await pick(ui,raw)
    assert.match(ui.el('modal').innerHTML,/confirmImport/)
    await pick(ui,bad)
    assert.match(ui.el('modal').innerHTML,/repeated save field/)
    assert.doesNotMatch(ui.el('modal').innerHTML,/confirmImport/)
    ui.click('confirmImport')
    assert.deepEqual(m,saved)
    let finish
    const slow=pick(ui,{size:raw.length,text:()=>new Promise(done=>finish=done)})
    await pick(ui,bad)
    finish(raw);await slow
    assert.doesNotMatch(ui.el('modal').innerHTML,/confirmImport/)
    assert.deepEqual(load(db).w,decode(first))
    const w=JSON.parse(raw)
    w.heroes[0].memories=['雪, quoted "blade":0 and \\ symbols { }']
    const valid=q(Object.fromEntries(Object.entries(w).reverse()),null,2)
    const long=valid.padEnd(SAVE_LIMIT)
    assert.equal(decode(long).heroes[0].reinforcement,3)
    assert(Buffer.byteLength(long)>SAVE_LIMIT)
    await pick(ui,long)
    assert.doesNotMatch(ui.el('modal').innerHTML,/confirmImport/)
    await pick(ui,valid);ui.click('close');ui.click('confirmImport')
    assert.deepEqual(m,saved)
    await pick(ui,valid);ui.click('confirmImport')
    assert.deepEqual(load(db).w,decode(valid))
    ui.click('export')
    assert.deepEqual(decode(await ui.downloads.at(-1).text()),decode(valid))
  }
})

test('Classic host checks both seats before touching the room, temp file or original backup',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'wob-rooms-')),file=join(folder,'room.json')
  t.after(()=>rmSync(folder,{recursive:true,force:true}))
  const original=await engine(prior),w=original.createWorld(99,'Rowan',0,0)
  original.install(w,original.bundled)
  assert(original.switchHero(w,{name:'Mira',race:1,affinity:1},'auto'))
  assert(original.switchHero(w,{id:1},'auto'))
  for(const i of [0,3]){
    const h=w.heroes[i]
    h.ore=14
    for(let j=0;j<3;j++)assert(original.command(w,h,'forge'))
  }
  const snapshot=()=>readdirSync(folder).sort().map(k=>[k,sha(readFileSync(join(folder,k)))])
  const old=q(w)
  for(const sample of [old,q(decode(old))]){
    const x=JSON.parse(sample),key=x.v===3?'blade':'reinforcement'
    for(const i of [0,3])for(const rank of [0,3]){
      const src=q(x.heroes[i]),invalid=sample.replace(src,()=>'{'+q(key)+':'+rank+','+src.slice(1))
      for(const existing of [false,true]){
        writeFileSync(file,invalid)
        writeFileSync(file+'.tmp','unrelated prior temp')
        if(existing)writeFileSync(file+'.pre-v4',old)
        else rmSync(file+'.pre-v4',{force:true})
        const before=snapshot()
        assert.throws(()=>room({file}),/Duplicate/)
        assert.deepEqual(snapshot(),before)
      }
    }
  }
  const clean=join(folder,'valid.json')
  writeFileSync(clean,old)
  const g=room({file:clean})
  assert.equal(g.seats.length,2)
  for(const seat of g.seats)seat.last=Date.now()
  g.step();g.persist()
  assert.equal(readFileSync(clean+'.pre-v4','utf8'),old)
  assert.equal(room({file:clean}).seats.length,2)
  const next=decode(readFileSync(clean,'utf8'))
  assert.deepEqual([0,3].map(i=>[next.heroes[i].reinforcement,next.heroes[i].ore]),[[3,5],[3,5]])
  const previous=await from(prior,'host/server.mjs')
  assert.equal(previous.room({file:clean+'.pre-v4'}).seats.length,2)
  assert.equal(readFileSync(clean+'.pre-v4','utf8'),old)
})

test('Standard still rejects a duplicated hero field after rebuilding all outer checksums',async()=>{
  const current=await engine('.')
  for(const path of [prior,'.']){
    const writer=await engine(path),draft=writer.prepareFrontier(42,128,'Rowan',0,0,true)
    while(!draft.stage.slice()){}
    const w=draft.finish()
    const input=await writer.encode(w),key=w.v===3?'blade':'reinforcement'
    const intact=await current.encode(await current.decode(input))
    for(const i of [0,3]){
      const p=JSON.parse(input),actor=q(JSON.parse(p.bodies[0]).heroes[i])
      const revised=actor.replace(q(key)+':0',q(key)+':3,'+q(key)+':0')
      assert.notEqual(actor,revised)
      const bytes=p.bodies[0].replace(actor,()=>revised)
      assert.notEqual(bytes,p.bodies[0])
      p.bodies[0]=bytes
      Object.assign(p.manifest.files[0],{bytes:Buffer.byteLength(bytes),hash:sha(bytes)})
      p.checksum=sha(q(p.manifest))
      await assert.rejects(current.decode(q(p)),/Noncanonical or duplicated JSON field/)
    }
    assert.deepEqual(JSON.parse(intact).bodies.slice(1),JSON.parse(input).bodies.slice(1))
    assert.equal(await current.encode(await current.decode(input)),intact)
  }
})
