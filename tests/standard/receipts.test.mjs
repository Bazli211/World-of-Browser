import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {MemoryStore} from '../../src/persistence/database.ts'
import {probe} from '../../src/persistence/vault.ts'

test('G8 a suspended write cannot claim success or replace the selected copy',{timeout:20000},async()=>{
  // Use the emitted status and picker code with the real vault on a faultable store.
  const script=readFileSync('Standard.html','utf8').split('<script>')[1].split('modules["app"]=')[0]
  const factory=Function('open',script.replace('modules["campbook"]=',
    'modules["persistence/vault"].openVault=open;\nmodules["campbook"]=')+'\nreturn modules')
  const storage=new MemoryStore(),statuses=[]
  const entered=Promise.withResolvers(),leave=Promise.withResolvers()
  let closing=false
  const vault=await probe(storage,async phase=>{
    if(closing&&phase==='verify:before'){
      entered.resolve()
      await leave.promise
      throw Error('tab closed')
    }
  })
  const bundle=factory(async()=>vault)
  const book=bundle.campbook.campbook(s=>statuses.push(s))
  const fresh=(seed,progress=()=>{},signal)=>book.create(seed,128,'Rowan',0,0,progress,signal)
  for(let i=1;i<=4;i++)await fresh(i)
  const w=await fresh(5),id=await vault.selected()
  const one=await book.list(),two=await book.list(4)
  assert.deepEqual([one.copies.length,one.more,two.copies.length,two.more],[4,true,1,false])
  assert.equal(new Set([...one.copies,...two.copies].map(c=>c.id)).size,5)
  const stop=new AbortController()
  assert.equal(await fresh(6,s=>{if(s.includes('Verifying'))stop.abort()},stop.signal),undefined)
  await assert.rejects(fresh(-1))
  assert.equal(await vault.selected(),id)
  assert.equal((await vault.list()).length,5)
  assert.ok(await book.save(w))
  closing=true
  bundle.engine.tick(w)
  const pending=book.save(w)
  await entered.promise
  assert.deepEqual(statuses,['Saving · 0','Saved · 0','Saving · 1'])
  const restart=await probe(storage)
  assert.equal((await restart.read(id)).tick,0)
  leave.resolve()
  assert.equal(await pending,false)
  assert.match(statuses.at(-1),/^Unsaved/)
  assert.equal((await restart.read(id)).tick,0)
  closing=false
  assert.ok(await book.save(w,true))
  assert.equal(statuses.at(-1),'Saved · 1')
  assert.equal((await restart.read(id)).tick,1)
})
