import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inspect,rotate,slots,priorSlots,rollbackKey,load,save,decode} from '../../src/storage.ts'
import {paid,packet,store} from '../integrity/examples.mjs'

const hero=await paid('.'),zero=await paid('.',0),edited=decode(hero)
edited.heroes[0].gold++
const old=readFileSync('tests/fixtures/room-051.json','utf8')
const good=packet(8,hero),other=packet(8,JSON.stringify(edited))
for(const [side,key] of slots.entries()){
  const dest=slots[1-side]
  const setup=()=>{
    const m=new Map([[key,good],[dest,'{']]),db=store(m)
    return {m,db,s:{base:inspect(db)}}
  }
  test('Source changes stop writes, including a legitimate newer zero or a changed legacy family '+side,()=>{
    for(const change of [m=>m.set(key,other),m=>m.set(key,packet(8,zero)),m=>m.set(dest,packet(9,zero)),
      m=>m.delete(key),m=>m.set(dest,packet(9,hero.replace('"v":4','"v":5'))),m=>m.set(dest,other)]){
      const {m,db,s}=setup()
      change(m)
      const start=new Map(m)
      assert.equal(rotate(db,s,edited),false)
      assert.deepEqual(m,start)
      m.set(key,good);m.set(dest,'{')
      assert.equal(rotate(db,s,edited),false)
    }
    const m=new Map([[priorSlots[side],packet(5,old)]]),db=store(m)
    const s={base:inspect(db)}
    m.set(key,packet(1,zero))
    assert.equal(rotate(db,s,decode(old),old),false)
    assert(!m.has(rollbackKey))
  })
  test('Distinguish absent, unreadable, malformed, identical and conflicting copies '+side,()=>{
    const {m,db,s}=setup()
    assert(s.base.damaged)
    const offline={...db,getItem(k){if(k===dest)throw Error();return m.get(k)}}
    assert.equal(inspect(offline).error,'read')
    assert.throws(()=>rotate(offline,s,edited))
    assert.equal(m.get(key),good)
    m.set(dest,good)
    assert.equal(inspect(db).error,'')
    m.set(dest,other)
    const pair=inspect(db)
    assert.equal(pair.error,'tie')
    assert.equal(rotate(db,{base:pair},edited),false)
    assert.equal(m.get(dest),other)
    m.clear()
    assert(!inspect(db).damaged)
    assert(rotate(db,{base:inspect(db)},decode(zero)))
  })
  test('Unknown publication keeps a single receipt. Only the exact winning envelope can be acknowledged '+side,()=>{
    for(const mode of ['quota','ignored','partial','missing','after','readback','later','rewrapped','wrong slot']){
      const {m,db,s}=setup()
      let writes=0
      const broken={getItem(k){
        if(k===dest&&writes&&mode==='readback')throw Error()
        return db.getItem(k)
      },setItem(k,v){
        assert.equal(k,dest)
        writes++
        if(mode==='quota')throw Error()
        if(mode==='ignored')return
        if(mode==='missing')return m.delete(k)
        db.setItem(k,mode==='partial'?v.slice(0,-4):v)
        if(!['partial','readback'].includes(mode))throw Error()
      }}
      assert.throws(()=>rotate(broken,s,edited))
      assert.equal(m.get(key),good)
      assert.equal(writes,1)
      assert.equal(s.attempt.key,dest)
      if(mode==='later')save(db,decode(zero))
      if(mode==='rewrapped')m.set(dest,m.get(dest)+' ')
      if(mode==='wrong slot'){m.set(key,m.get(dest));m.delete(dest)}
      const before=new Map(m),external=['later','rewrapped','wrong slot'].includes(mode)
      assert.equal(rotate(db,s,edited),!external)
      if(external){assert.deepEqual(m,before);continue}
      assert.equal(s.attempt,undefined)
      assert.deepEqual(Object.keys(s.base.raw),[dest])
      assert.deepEqual(s.base.head,{key:dest})
      assert.equal(load(db).rev,9)
      assert.equal(m.get(key),good)
      if(['after','readback'].includes(mode))assert.deepEqual(m,before)
      assert(rotate(db,s,decode(zero)))
      assert.equal(load(db).rev,10)
    }
  })
}
