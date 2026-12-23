import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createWorld,tick} from '../src/engine.ts'
import {decode,load,originals,priorSlots,rollbackKey,save,slots} from '../src/storage.ts'
import {harness} from './ui-harness.mjs'

const source=readFileSync(new URL('./fixtures/room-051.json',import.meta.url),'utf8')
const entry=(world,rev)=>JSON.stringify({rev,world})
const store=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)})
const original=()=>new Map([[priorSlots[0],entry(source,20)],[priorSlots[1],entry(source.trim(),19)]])
const before=m=>priorSlots.map(k=>m.get(k))

test('new rotations leave both released slots intact, even after a newer world, damage and recovery',()=>{
  const m=original(),db=store(m),old=before(m)
  assert.equal(load(db).w.tick,1800)
  assert.equal(m.size,2)
  const ui=harness(m)
  ui.click('resume');ui.advance(60)
  ui.key('Escape');ui.events['window:blur']();ui.events['window:pagehide']()
  assert.equal(load(db).w.tick,1860)
  assert.equal(m.get(rollbackKey),source)
  assert.deepEqual(before(m),old)
  const fresh=createWorld(73,'Sora',1,0)
  save(db,fresh);tick(fresh);save(db,fresh)
  assert.deepEqual(load(db).w,fresh)
  for(const slot of slots)m.set(slot,'{')
  assert.equal(load(db).fallback,true)
  assert.equal(load(db).w.tick,1800)
  assert.deepEqual(before(m),old)
  for(const k of priorSlots)m.delete(k)
  const title=harness(m)
  assert.match(title.el('panel').innerHTML,/Previous version saves/)
  assert.deepEqual(originals(db),[source])
})
test('a mixed RC1 pair resumes the latest game and still offers the last old-readable save',async()=>{
  const m=original(),w=decode(source)
  tick(w)
  m.set(priorSlots[1],entry(JSON.stringify(w),21))
  const old=before(m),ui=harness(m)
  ui.click('resume');ui.click('menu')
  assert.equal(load(store(m)).w.tick,w.tick)
  ui.click('previous');ui.click('original-0')
  assert.equal(await ui.downloads[0].text(),source)
  assert.deepEqual(before(m),old)
  assert.equal(m.has(rollbackKey),false)
  m.set(priorSlots[1],'{')
  assert.deepEqual(originals(store(m)),[source])
})

test('quota, truncated backup, readback and first rotation failures preserve the original and permit retry',()=>{
  for(const fail of ['quota','truncated','readback','rotation','after']){
    const m=original(),old=before(m),db=store(m),w=load(db).w
    const writes=[]
    const broken={
      getItem(k){
        if(fail==='readback'&&k===rollbackKey&&writes.length)throw Error('read failure')
        return db.getItem(k)
      },
      setItem(k,value){
        writes.push(k)
        if(fail==='quota'||fail==='rotation'&&slots.includes(k))throw Error('quota')
        db.setItem(k,fail==='truncated'?value.slice(0,10):value)
        if(fail==='after'&&slots.includes(k))throw Error('interrupt')
      }
    }
    assert.throws(()=>save(broken,w,source))
    assert.deepEqual(before(m),old)
    assert.equal(writes[0],rollbackKey)
    if(['quota','truncated','readback'].includes(fail))assert.equal(writes.length,1)
    assert.deepEqual(load(db).w,w)
    if(fail==='truncated'){
      const bad=new Map(m)
      assert.throws(()=>save(db,w,source))
      assert.deepEqual(bad,m)
      assert.deepEqual(originals(db),[source])
      continue
    }
    save(db,w,source)
    assert.equal(m.get(rollbackKey),source)
    assert.deepEqual(before(m),old)
  }
})

test('unsaved warning and a retry after storage returns retain the original tick',()=>{
  const m=original(),set=m.set.bind(m),ui=harness(m)
  m.set=()=>{throw Error('unavailable')}
  ui.click('resume')
  assert.match(ui.el('saved').textContent,/Unsaved/)
  assert.equal(m.size,2)
  m.set=set
  ui.advance(50)
  assert.equal(ui.el('saved').textContent,'Saved locally')
  assert.equal(m.get(rollbackKey),source)
  assert.equal(load(store(m)).w.tick,1850)
})

test('import preview and cancellation are read-only. A later same-ID upgrade never replaces the first download',async()=>{
  const ui=harness()
  const preview=async raw=>{
    ui.el('import').files=[new Blob([raw])]
    await ui.el('import').onchange()
    assert.match(ui.el('modal').innerHTML,/confirmImport/)
  }
  await preview(source)
  ui.click('close')
  assert.equal(ui.memory.size,0)
  await preview(source);ui.click('confirmImport')
  const other=JSON.parse(source)
  other.heroes[0].name='Ronan'
  await preview(JSON.stringify(other));ui.click('confirmImport')
  assert.equal(load(store(ui.memory)).w.heroes[0].name,'Ronan')
  const restarted=harness(ui.memory)
  const state=new Map(ui.memory)
  restarted.click('previous');restarted.click('original-0')
  assert.deepEqual(ui.memory,state)
  assert.equal(await restarted.downloads[0].text(),source)
  assert.equal(ui.memory.get(rollbackKey),source)
})

test('an unavailable live slot cannot be mistaken for an empty destination during import',()=>{
  const m=original(),db=store(m)
  const w=createWorld(18,'Rain',0,0)
  save(db,w);tick(w);save(db,w)
  const left=slots.map(k=>m.get(k))
  assert.throws(()=>save({...db,getItem(k){
    if(k===slots[1])throw Error('storage blocked')
    return db.getItem(k)
  }},decode(source),source),/storage blocked/)
  assert.deepEqual(slots.map(k=>m.get(k)),left)
  assert.deepEqual(load(db).w,w)
  assert.equal(m.get(rollbackKey),source)
})
