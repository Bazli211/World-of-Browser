// Enumerate every primitive exactly where the adapter carries it out, including
// both sides of each mutation inside an otherwise atomic transaction.
import assert from 'node:assert/strict'
import {Vault} from '../../src/persistence/vault.ts'
import {MemoryStore} from '../../src/persistence/database.ts'
import {encode} from '../../src/persistence/codec.ts'
import {tick} from '../../src/engine.ts'
import {basin} from './world.mjs'

const keyName=k=>k.replace(/[\da-f-]{36}/g,'ID')
export async function faultMatrix(){
  const db=new MemoryStore(),v=new Vault(db)
  const w=basin().w,session=await (await v.preview(await encode(w))).confirm()
  const {id}=session
  tick(w)
  await session.save(w)
  const previous=session.raw,initial=db.rows
  tick(w)
  const current=await encode(w)
  const results=[]
  async function trace(mode,failAt){
    db.rows=new Map(initial)
    const sequence=[]
    let phase=''
    const put=step=>{
      sequence.push(step)
      if(sequence.length===failAt)throw new DOMException('Injected interruption','AbortError')
    }
    const vault=new Vault(db)
    // Re-open a writer before fault injection so the matrix targets publication.
    const writer=mode==='save'?await vault.takeover(id):undefined
    const pending=mode==='import'?await vault.preview(current):undefined
    vault.hook=name=>{phase=name;put(name)}
    db.fault=(op,key)=>put([phase,op,keyName(key)].join(' '))
    let response
    try{
      if(writer){
        const receipt=await writer.save(w)
        response=receipt.cleanupPending?'cleanup deferred':'verified'
      }else{
        await pending.confirm()
        response='selected'
      }
    }catch(e){
      assert.equal(e.name,'AbortError')
      response='interrupted'
    }finally{db.fault=undefined}
    const reopened=new Vault(db)
    const selection=await reopened.selected()
    const view=await reopened.read(selection)
    assert.ok(view.raw===previous||view.raw===current,'mixed generation')
    const installed=view.raw===current
    if(response!=='interrupted')assert.ok(installed)
    if(mode==='save'){
      assert.equal(selection,id)
      // Remove either root independently. Any surviving root must decode.
      for(const slot of [0,1]){
        const single=new MemoryStore()
        single.rows=new Map(db.rows)
        single.rows.delete(id+'/root/'+slot)
        const recovered=await new Vault(single).read(id)
        assert.equal(recovered.serial,installed?(slot?2:3):(slot?2:1))
        if(recovered.serial>=2)assert.equal(recovered.raw,recovered.serial===3?current:previous)
      }
    }else{
      assert.equal((await reopened.read(id)).raw,previous)
      assert.equal(selection!==id,installed)
      assert.equal((await reopened.list()).length,installed?2:1)
    }
    if(failAt)results.push({mode,step:failAt,point:sequence[failAt-1],response,recovered:installed?'new':'previous'})
    return sequence
  }
  for(const mode of ['save','import']){
    const steps=await trace(mode)
    for(const [index,step] of steps.entries()){
      const actual=await trace(mode,index+1)
      assert.equal(actual[index],step)
    }
  }
  return results
}
