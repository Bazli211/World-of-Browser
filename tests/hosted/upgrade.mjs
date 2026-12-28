import {legacy as asOld,historical} from '../forge/compare.mjs'
// Open actual G.2.4 disk records, then restart while approaching or stopped.
import {readFile,mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {openVault} from '../../host/large/vault.mjs'
import {encode} from '../../src/persistence/codec.ts'
import {manifest} from '../../host/large/room.mjs'
import {client} from '../large/client.mjs'
import {walk} from './fixture.mjs'

const old=await import(pathToFileURL(resolve(process.argv[2],'host/large/vault.mjs')))
const restore=join(process.argv[3],'small-1007-385.wob.json'),raw=await readFile(restore,'utf8')
for(const end of [448,449]){
  const dir=await mkdtemp(join(tmpdir(),'room-upgrade-'))
  try{
    const previous=await old.openVault(dir,{standard:true,restore,approve:async()=>true})
    assert.equal(previous.room.protocol,'wob-coop-4')
    assert.throws(()=>previous.room.exchange(previous.room.seats[0],{manifest,protocol:'wob-coop-5',join:''}),/Reload or update/)
    await previous.close(false)
    const current=await openVault(dir,{standard:true})
    const {room}=current,[s]=room.seats
    assert.equal(room.id,previous.room.id)
    assert.equal(historical(await encode(room.w)),raw)
    const a=client(room,0),b=client(room,1)
    a.poll(0);b.poll(0)
    for(let n=1;room.w.tick<end;n++){
      a.poll(n*100,walk(n,0,1,{x:78,y:94}))
      b.poll(n*100)
      assert(room.step(n*100))
    }
    if(end===448)assert.equal(s.walk.idle,23)
    else assert.equal(s.nav.reason,'occupied')
    const saved=await encode(room.w)
    assert(await current.close())
    const vault=await openVault(dir,{standard:true})
    assert.equal(vault.room.id,room.id)
    assert.equal(await encode(vault.room.w),saved)
    for(const i of [1,0]){
      const c=client(vault.room,i)
      assert.equal(c.poll(0).view.nav,null)
      assert(!vault.room.seats[i].held)
    }
    assert.throws(()=>vault.room.exchange(vault.room.seats[0],a.request()),{status:403})
    await vault.close(false)
    console.log('G25_UPGRADE',end,'both neutral, identical portable save')
  }finally{await rm(dir,{recursive:true,force:true})}
}
