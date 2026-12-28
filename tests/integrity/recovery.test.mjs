import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {decode,save,load,originals,slots,paidSlots,priorSlots,oldSlots,legacySlots,rollbackKey} from '../../src/storage.ts'
import {harness} from '../ui-harness.mjs'
import {sha} from '../forge/control.mjs'
import {packet,paid,store,prior,scenarios} from './examples.mjs'

const source=await paid('.'),before=await paid(prior)
const fixture=name=>readFileSync('tests/fixtures/'+name+'.json','utf8')
const backup=packet(8,source),bad=scenarios(source).find(x=>x[0]==='down')[2]
const dbFor=(side,raw=bad)=>new Map([[slots[side],backup],[slots[1-side],raw]])
const held=w=>w.heroes.map(h=>[h.id,h.name,h.ore,h.reinforcement])
const expected=held(decode(source))

test('First repair writes only the damaged slot. A legitimate zero rank can win the next rotation',async()=>{
  for(const side of [0,1])for(const damaged of [bad,bad.replace('"rev":9','"rev":1'),'',scenarios(source).at(-1)[2]]){
    const memory=dbFor(side,damaged),db=store(memory),initial=new Map(memory)
    for(let i=0;i<2;i++){
      const selected=load(db)
      assert.deepEqual([selected.rev,selected.recovered,selected.source],[8,true,source])
      assert.deepEqual(originals(db),[])
    }
    const ui=harness(memory)
    assert.match(ui.el('panel').innerHTML,/Recovered a valid save/)
    ui.advance(100);ui.events['window:blur']()
    assert.deepEqual(memory,initial)
    ui.click('resume')
    assert.equal(memory.get(slots[side]),backup)
    const state=load(db)
    assert(!state.recovered&&state.i===1-side)
    assert.deepEqual(held(state.w),expected)
    const cold=harness(new Map(memory))
    cold.click('resume')
    assert.deepEqual(held(cold.snapshot()),expected)
  }
  const zero=await paid('.',0)
  const m=dbFor(0,packet(9,zero)),db=store(m)
  const chosen=load(db)
  assert.equal(chosen.rev,9)
  assert.equal(chosen.recovered,false)
  save(db,chosen.w)
  assert.equal(load(db).w.heroes[0].reinforcement,0)
  assert.equal(m.get(slots[1]),packet(9,zero))
})

test('Six interrupted first writes in each orientation retain the good bytes, permit export and retry',async()=>{
  for(const side of [0,1])for(const fault of ['quota','missing','short','after','readback','offline']){
    const memory=dbFor(side),ui=harness(memory),get=memory.get.bind(memory),set=memory.set.bind(memory)
    const target=slots[1-side],writes=[]
    memory.set=(k,value)=>{
      writes.push(k)
      if(fault==='quota')throw new DOMException('Full','QuotaExceededError')
      if(fault==='missing')return memory
      set(k,fault==='short'?value.slice(0,-8):value)
      if(fault==='after')throw Error('Stopped')
      return memory
    }
    memory.get=k=>{
      if(k===target&&(fault==='offline'||fault==='readback'&&writes.length))throw Error('Unavailable')
      return get(k)
    }
    ui.click('resume')
    assert.match(ui.el('saved').textContent,/Unsaved/)
    assert.deepEqual(writes,fault==='offline'?[]:[target])
    assert.equal(get(slots[side]),backup)
    ui.click('export')
    assert.deepEqual(held(decode(await ui.downloads[0].text())),expected)
    const restart=load(store(new Map(memory)))
    assert.deepEqual(held(restart.w),expected)
    const hero=restart.w.heroes[0]
    console.log('REPAIR',JSON.stringify({fault,side,writes,selected:restart.rev,warning:restart.recovered,
      rank:hero.reinforcement,ore:hero.ore,retained:Buffer.byteLength(backup),hash:sha(get(slots[side]))}))
    memory.get=get;memory.set=set
    ui.events['window:blur']()
    assert.equal(ui.el('saved').textContent,'Saved locally')
    assert.deepEqual(held(load(store(memory)).w),expected)
  }
})

test('Unusable pairs never create a replacement. Explicit recovery preserves each older writer and original export',async()=>{
  const empty=new Map([[slots[0],bad],[slots[1],'{']]),ui=harness(empty)
  const bytes=new Map(empty)
  ui.advance(120);ui.events['window:pagehide']()
  assert.match(ui.el('panel').innerHTML,/No readable save/)
  assert.doesNotMatch(ui.el('panel').innerHTML,/data-act="resume"/)
  assert.deepEqual(empty,bytes)
  for(const [keys,text] of [[paidSlots,before],[priorSlots,fixture('room-051')],[oldSlots,fixture('f03-legacy-v2')],[legacySlots,fixture('vale-v1')]]){
    for(const side of [0,1]){
      const map=new Map(empty),db=store(map)
      map.set(keys[side],packet(8,text));map.set(keys[1-side],'{')
      const first=new Map(map),game=harness(map)
      assert.match(game.el('panel').innerHTML,/Recover older save/)
      game.click('previous');game.click('original-0')
      assert.equal(await game.downloads[0].text(),text)
      assert.deepEqual(map,first)
      game.click('close');game.click('resume')
      assert.equal(map.get(rollbackKey),text)
      assert.equal(map.get(keys[side]),packet(8,text))
      assert.equal(map.get(keys[1-side]),'{')
      assert.deepEqual(load(db).w,decode(text))
    }
  }
})

test('Future, hidden future, exhausted revision and read faults fence rotation without losing a valid rollback export',()=>{
  const future=source.replace('"v":4','"v":5')
  const hidden=source.replace('"v":4','"v":5,"\\u0076":4')
  for(const entry of [packet(9,future),packet(9,hidden),packet(-1,future),
    '{"world":'+JSON.stringify(future)+',"w\\u006frld":'+JSON.stringify(source)+',"rev":9}',
    '{"rev":1,"rev":9,"world":'+JSON.stringify(future)+'}']){
    for(const side of [0,1]){
      const m=dbFor(side,entry),initial=new Map(m),s=store(m)
      assert.throws(()=>load(s),{name:'NotSupportedError'})
      assert.throws(()=>save(s,decode(source),before),{name:'NotSupportedError'})
      initial.set(rollbackKey,before)
      const ui=harness(m)
      assert.match(ui.el('panel').innerHTML,/Keep the originals/)
      ui.advance(100)
      assert.deepEqual(m,initial)
    }
  }
  for(const side of [0,1]){
    const m=dbFor(side),initial=new Map(m),s=store(m)
    assert.throws(()=>save({...s,getItem:k=>{if(k===slots[side])throw Error('offline');return m.get(k)}},decode(source),before))
    initial.set(rollbackKey,before)
    assert.deepEqual(m,initial)
    m.set(slots[side],packet(Number.MAX_SAFE_INTEGER,source))
    assert.throws(()=>save(s,decode(source),before))
    assert.equal(m.get(rollbackKey),before)
    assert.equal(m.get(slots[1-side]),bad)
  }
})

test('A damaged rollback file is never replaced. An intact one survives a different older import',()=>{
  for(const old of ['{',before.replace('"blade":3','"blade":3,"blade":0'),fixture('vale-v1')]){
    const memory=dbFor(0)
    memory.set(rollbackKey,old)
    const snapshot=new Map(memory),db=store(memory)
    if(old===fixture('vale-v1')){
      save(db,decode(before),before)
      assert.equal(originals(db)[0],old)
    }else{
      assert.throws(()=>save(db,decode(before),before))
      assert.deepEqual(memory,snapshot)
    }
    assert.equal(memory.get(rollbackKey),old)
  }
})
