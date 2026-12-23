// Portable data contracts, tested with a fault-injectable key/value adapter.
// This is a prototype, not a replacement for the validated small-world reader.
import {createHash,randomUUID} from 'node:crypto'
import {bounded,ensure,only} from '../src/regions.ts'
import {decode} from '../src/storage.ts'

const json=JSON.stringify,bytes=Buffer.byteLength
const digest=s=>createHash('sha256').update(s).digest('hex')
const limit=512000
const inventory=files=>digest(json(files.map(({id,bytes,hash})=>[id,bytes,hash])))
export function pack(world,pages={}){
  const files=[['world',world],...Object.entries(pages)].map(([id,v])=>{
    const body=json(v)
    return {id,bytes:bytes(body),hash:digest(body),body}
  })
  return {format:'wob-export-1',world:world.worldId,tick:world.tick,index:inventory(files),files}
}

export function unpack(snapshot){
  only(snapshot,'format world tick index files')
  const {format,world,tick,files}=snapshot
  ensure(format==='wob-export-1'&&Array.isArray(files)&&bounded(files.length,1,65))
  let total=0
  const seen=new Set()
  for(const f of files){
    only(f,'id bytes hash body')
    ensure(typeof f.id==='string'&&/^[a-z][a-z0-9.-]{0,63}$/.test(f.id)&&!seen.has(f.id))
    seen.add(f.id)
    ensure(typeof f.body==='string'&&f.body.length<=limit&&bytes(f.body)===f.bytes&&(total+=f.bytes)<=8*limit)
    ensure(digest(f.body)===f.hash)
    JSON.parse(f.body)
  }
  ensure(files[0].id==='world'&&inventory(files)===snapshot.index)
  const data=decode(files[0].body)
  ensure(data.worldId===world&&data.tick===tick)
  return data
}

// A fresh local instance per import, independent of the world ID and RNG.
// Store.set must replace one key atomically. Checkpoint UUIDs never reuse
// even partially written page addresses. Never overwrite the last good slot.
export function openStore(db,instance=randomUUID()){
  ensure(/^[a-z0-9-]{1,64}$/.test(instance))
  const prefix=instance+'/',root=i=>prefix+'root/'+i
  function read(raw){
    const {body,hash}=JSON.parse(raw)
    ensure(digest(body)===hash)
    const {owner,checkpoint,serial,manifest}=JSON.parse(body)
    ensure(owner===instance&&/^[a-f0-9-]{36}$/.test(checkpoint)&&bounded(serial,1,Number.MAX_SAFE_INTEGER))
    for(const f of manifest.files)f.body=db.get(prefix+checkpoint+'/'+f.id)
    unpack(manifest)
    return {manifest,serial,checkpoint}
  }
  function roots(){
    const valid=[]
    for(const slot of [0,1]){
      const raw=db.get(root(slot))
      if(raw!==undefined)try{valid.push({slot,...read(raw)})}catch{}
    }
    return valid.sort((a,b)=>b.serial-a.serial)
  }
  function recover(){
    const found=roots()[0]
    ensure(found,'No complete checkpoint')
    return found.manifest
  }
  function commit(snapshot){
    unpack(snapshot)
    const prev=roots()[0],slot=prev?1-prev.slot:0
    const checkpoint=randomUUID(),serial=(prev?.serial??0)+1
    const files=snapshot.files.map(({body,...meta})=>{
      db.set(prefix+checkpoint+'/'+meta.id,body)
      return meta
    })
    const body=json({owner:instance,checkpoint,serial,manifest:{...snapshot,files}})
    const raw=json({body,hash:digest(body)})
    read(raw)
    db.set(root(slot),raw)
    ensure(read(db.get(root(slot))).checkpoint===checkpoint)
    return checkpoint
  }
  function compact(){
    const keep=roots().map(r=>prefix+r.checkpoint+'/')
    ensure(keep.length)
    for(const k of db.keys())if(k.startsWith(prefix)&&!k.startsWith(prefix+'root/')&&!keep.some(p=>k.startsWith(p)))db.delete(k)
  }
  return {instance,commit,recover,compact}
}
