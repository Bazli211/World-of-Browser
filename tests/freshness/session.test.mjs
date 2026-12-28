import {test} from 'node:test'
import assert from 'node:assert/strict'
import {harness} from '../ui-harness.mjs'
import {decode,slots,load,save} from '../../src/storage.ts'
import {paid,store,packet} from '../integrity/examples.mjs'

const raw=await paid('.',2),zero=await paid('.',0),rich=decode(raw)
rich.heroes[0].ore=8
const seed=()=>new Map([[slots[0],packet(6,JSON.stringify(rich))]])
async function pick(a,file){
  const input=a.el('import')
  input.files=[typeof file==='string'?new Blob([file]):file]
  await input.onchange()
}
function gate(m){
  const jobs=[]
  const game=harness(m,390,undefined,undefined,{request(name,options,run){
    assert.equal(name,'wob.classic')
    assert(options.ifAvailable&&!options.steal)
    jobs.push(run)
    return Promise.resolve()
  }})
  return {game,jobs}
}

test('Coalesce queued writes, recheck under exclusive access, keep the stale journey and export both',async()=>{
  for(const first of [0,1]){
    const m=seed(),both=[gate(m),gate(m)]
    for(const [i,{game,jobs}] of both.entries()){
      game.click('resume')
      game.advance(2+i)
      for(let j=0;j<100;j++)game.events['window:blur']()
      assert.equal(jobs.length,1)
    }
    const winner=both[first],loser=both[1-first],a=loser.game
    winner.jobs.shift()({})
    const frozen=new Map(m),stored=load(store(m))
    assert.equal(stored.rev,7)
    assert.equal(stored.w.tick,2+first)
    loser.jobs.shift()({})
    assert.match(a.el('saved').textContent,/Unsaved/)
    assert.match(a.el('modal').innerHTML,/Export this journey/)
    a.click('export');a.click('review');a.click('local')
    const [journey,backup]=await Promise.all(a.downloads.map(async x=>decode(await x.text())))
    assert.equal(journey.tick,3-first)
    assert.deepEqual(stored.w,backup)
    a.click('portable');a.advance(101);a.click('menu');a.click('home')
    assert(a.el('title').hidden)
    assert.equal(loser.jobs.length,0)
    assert.deepEqual(m,frozen)
    a.click('review');a.click('discard')
    a.click('resume');loser.jobs.shift()({})
    a.key('j');a.click('do-forge:2');loser.jobs.shift()({})
    a.events['window:blur']();loser.jobs.shift()({})
    for(const key of slots)assert.equal(decode(JSON.parse(m.get(key)).world).heroes[0].reinforcement,3)
    const cold=harness(m)
    cold.click('resume')
    for(const text of [JSON.stringify(journey),zero]){
      await pick(cold,text);cold.click('confirmImport')
      assert.deepEqual(load(store(m)).w,decode(text))
    }
  }
})
test('A busy lock cannot trigger an uncoordinated save or a false return to title',()=>{
  const m=seed(),{game,jobs}=gate(m)
  game.click('resume');game.click('menu');game.click('home')
  jobs.shift()(null)
  assert(game.el('title').hidden)
  assert.match(game.el('saved').textContent,/Unsaved/)
  assert.equal(load(store(m)).rev,6)
  game.click('retry');jobs.shift()({})
  assert.equal(load(store(m)).rev,7)
})
test('Replacement supersedes pending work before it can save or update the new status',async()=>{
  const m=seed(),{game,jobs}=gate(m)
  game.click('resume')
  await pick(game,zero);game.click('confirmImport')
  assert.equal(jobs.length,2)
  jobs.shift()({})
  assert.match(game.el('saved').textContent,/Saving/)
  assert.equal(load(store(m)).rev,6)
  jobs.shift()({})
  assert.deepEqual(load(store(m)).w,decode(zero))
})
test('Cancelling a slow picker or replacing the reviewed destination requires another decision',async()=>{
  const m=seed(),a=harness(m)
  let finish
  const wait=pick(a,{size:raw.length,text:()=>new Promise(done=>finish=done)})
  a.click('close')
  finish(raw);await wait
  assert.doesNotMatch(a.el('modal').innerHTML,/confirmImport/)
  await pick(a,zero)
  save(store(m),decode(raw))
  const before=new Map(m)
  a.click('confirmImport');a.click('confirmImport')
  assert.deepEqual(m,before)
  assert.match(a.el('panel').innerHTML,/changed/)
})
test('Installing a pack or transferring control cannot reset an existing session fence',()=>{
  for(const mode of ['hero','pack']){
    const m=seed(),a=harness(m)
    a.click('resume')
    save(store(m),decode(zero))
    const before=new Map(m)
    if(mode==='hero'){a.key('l');a.click('newhero');a.create('Mira')}
    else{a.click('moonrise');a.click('install')}
    a.events['window:blur']();a.click('export')
    assert.equal(a.downloads.length,1)
    assert.deepEqual(m,before)
  }
})

test('A queued close from a rejected file cannot cancel the next file read',async()=>{
  const m=seed(),a=harness(m)
  await pick(a,'{}')
  assert.match(a.el('modal').innerHTML,/Cannot import/)
  a.click('close')
  let resolve
  const wait=pick(a,{size:zero.length,text:()=>new Promise(done=>resolve=done)})
  a.events['modal:close']()
  resolve(zero)
  await wait
  assert.match(a.el('modal').innerHTML,/Use imported world/)
  assert.equal(load(store(m)).rev,6)
  const reading=pick(a,{size:raw.length,text:()=>new Promise(done=>resolve=done)})
  a.el('modal').close()
  a.events['modal:close']()
  resolve(raw)
  await reading
  assert.equal(a.el('modal').open,false)
  a.click('confirmImport')
  assert.equal(load(store(m)).rev,6)
})
