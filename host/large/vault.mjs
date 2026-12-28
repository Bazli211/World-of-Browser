import {mkdir,realpath,open,rename,unlink,stat,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {isDeepStrictEqual} from 'node:util'
import {digest,encode,decode,FILE_LIMIT} from '../../src/persistence/codec.ts'
import {ensure} from '../../src/regions.ts'
import {Room,manifest,runeManifest,bindings} from './room.mjs'
import {frontier} from './world.mjs'

// The empty lock file contains no save data. Node's bundled SQLite supplies
// a cross-process lock that the OS releases even after an unclean shutdown.
function exclusive(dir){
  const db=new DatabaseSync(join(dir,'.owner'))
  try{db.exec('PRAGMA journal_mode=MEMORY; BEGIN EXCLUSIVE')}catch{db.close();throw Error('Room busy or lock unavailable')}
  return ()=>db.close()
}
async function read(path,limit){
  ensure((await stat(path)).size<=limit,'Oversized save')
  return readFile(path,'utf8')
}
const same=(a,b)=>isDeepStrictEqual(a,b)
let packs
function compatible(w){
  if(!packs){
    const example=frontier(21,128)
    packs=[example.content,example.addons,example.regions.map(r=>r.pack)]
  }
  ensure(same(packs,[w.content,w.addons,w.regions.map(r=>r.pack)]),'Incompatible room content')
  return bindings(w)
}
async function inspect(path,slot){
  const raw=await read(path,2*FILE_LIMIT+4096)
  const {meta,body,sum}=JSON.parse(raw)
  ensure(JSON.stringify({meta,body,sum})===raw&&(meta.format==='wob-room-1'&&meta.manifest===manifest||meta.format==='wob-room-2'&&meta.manifest===runeManifest)&&
    Number.isSafeInteger(meta.generation)&&meta.generation>0&&meta.generation%2===slot&&
    /^[A-Za-z0-9_-]{24}$/.test(meta.room)&&sum===await digest(JSON.stringify(meta)+body),'Invalid room generation')
  const w=await decode(body)
  ensure(meta.world===w.worldId&&meta.tick===w.tick&&same(meta.seats,compatible(w)),'Room binding mismatch')
  ensure(!!w.progression===(meta.format==='wob-room-2'))
  if(w.progression){
    const receipts=meta.receipts
    ensure(Array.isArray(receipts)&&receipts.length===2)
    for(const [i,s] of receipts.entries()){
      ensure(s.id===meta.seats[i]&&Number.isSafeInteger(s.ack)&&s.ack>=0&&Array.isArray(s.history)&&s.history.length===Math.min(32,s.ack))
      for(const [j,a] of s.history.entries()){
        const k=JSON.parse(a.key)
        ensure(a.seq===s.ack-s.history.length+1+j&&k[0]===a.seq&&Number.isSafeInteger(k[2])&&Number.isSafeInteger(k[3])&&
          typeof k[1]==='string'&&k[1].length<100&&JSON.stringify(k)===a.key&&k.length===4&&a.result.seq===a.seq&&
          ['applied','rejected'].includes(a.result.status)&&Number.isSafeInteger(a.result.tick)&&a.result.tick>=1&&a.result.tick<=w.tick)
      }
    }
  }
  return {meta,w,slot,legacy:JSON.parse(body).manifest.schemas.simulation===3}
}
async function flush(path,text,hook){
  const file=await open(path,'wx',0o600)
  try{
    await file.writeFile(text)
    hook?.('written')
    await file.sync()
  }finally{await file.close()}
}
async function directorySync(dir){
  if(process.platform==='win32')return
  const d=await open(dir,'r')
  try{await d.sync()}finally{await d.close()}
}
export async function openVault(path,{create=frontier,restore,hook=()=>{},standard=false,approve,strict=false,pair}={}){
  await mkdir(path,{recursive:true,mode:0o700})
  const dir=await realpath(path),release=await exclusive(dir)
  const files=[0,1].map(i=>join(dir,'generation-'+i+'.json')),temp=join(dir,'.generation.tmp')
  try{
    const valid=[]
    let damaged=false
    for(const [i,file] of files.entries()){
      try{valid.push(await inspect(file,i))}
      catch(e){
        if(e.code==='ENOENT')continue
        if(e.code||e.name==='NotSupportedError')throw e
        damaged=true
      }
    }
    valid.sort((a,b)=>b.meta.generation-a.meta.generation)
    const latest=valid[0]
    if(valid.length===2)ensure(valid[1].meta.room===latest.meta.room&&valid[1].meta.world===latest.meta.world&&
      valid[1].meta.tick<=latest.meta.tick&&valid[1].meta.generation+1===latest.meta.generation,'Conflicting room generations')
    const staged=await stat(temp).catch(e=>{if(e.code!=='ENOENT')throw e})
    ensure(latest||(!damaged&&!staged),'No verified generation. Preserve this folder and restore a portable export into an empty room.')
    ensure(!restore||!latest,'Restore only into a new room directory')
    const w=latest?.w??(restore?await decode(await read(restore,FILE_LIMIT)):create())
    ensure(standard||!w.regions.some(r=>r.ranges),'Creature ranges require the Standard host')
    const ids=compatible(w)
    ensure(strict===!!w.progression&&(!strict||standard)&&valid.every(x=>!!x.w.progression===strict),'Room era differs. Preserve this folder.')
    if(pair)ensure(same(pair,ids.map(id=>w.heroes[id-1].race)),'Existing seat origins differ')
    if(standard&&restore){
      const seats=ids.map(id=>({id,name:w.heroes[id-1].name,level:w.heroes[id-1].level}))
      ensure(approve&&await approve(seats),'Seat assignment cancelled')
    }
    // Older hosts reserved a traveller without ending the trip. Only repair
    // the verified winner, and publish at its original tick before serving.
    if(latest?.legacy){
      // Hold the room lock. A crash during the copy can leave only a disposable
      // temporary file. Never replace a conflicting, already published backup.
      const archive=join(dir,'before-v4')
      await mkdir(archive,{recursive:true,mode:0o700})
      for(const [i,file] of files.entries()){
        const raw=await read(file,2*FILE_LIMIT+4096).catch(e=>{if(e.code!=='ENOENT')throw e})
        if(!raw)continue
        const copy=join(archive,'generation-'+i+'.json'),tmp=copy+'.tmp'
        const prior=await readFile(copy,'utf8').catch(e=>{if(e.code!=='ENOENT')throw e})
        // After the first v4 publication fails, its damaged slot may no longer
        // match the archived v3 bytes. Keep that backup and verify the intact
        // winning slot as usual. Two valid but conflicting copies still stop.
        if(prior!==undefined&&!valid.some(g=>g.slot===i))continue
        if(prior===undefined){
          await unlink(tmp).catch(e=>{if(e.code!=='ENOENT')throw e})
          await flush(tmp,raw)
          hook('archived')
          await rename(tmp,copy)
        }
        ensure(await readFile(copy,'utf8')===raw,'Conflicting pre-upgrade room backup')
      }
      await directorySync(archive)
      await directorySync(dir)
    }
    const repair=latest&&!!w.heroes[ids[1]-1].trip
    const room=new Room(w,latest?.meta.room,standard)
    if(strict&&latest)for(const [i,s] of room.seats.entries()){
      const {ack,history}=latest.meta.receipts[i]
      s.ack=ack;s.history=structuredClone(history)
    }
    let generation=latest?.meta.generation??0,busy=null,queued=false,closed=false
    room.durable=latest?.meta.tick??null
    if(latest)room.notice=(damaged||staged||valid.length===1&&generation>1?'Recovery · possible rollback to ':'Restart · restored ')+w.tick
    async function publish(){
      // encode() detaches the entire simulation before its first await.
      const meta={format:'wob-room-1',manifest,room:room.id,world:w.worldId,seats:bindings(w),tick:w.tick,generation:generation+1}
      if(strict)Object.assign(meta,{format:'wob-room-2',manifest:runeManifest,
        receipts:room.seats.map(({id,ack,history})=>({id,ack,history:structuredClone(history)}))})
      const body=await encode(w),sum=await digest(JSON.stringify(meta)+body)
      const slot=meta.generation%2
      const text=JSON.stringify({meta,body,sum})
      await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e})
      hook('captured')
      await flush(temp,text,hook)
      hook('flushed')
      ensure(same((await inspect(temp,slot)).meta,meta))
      hook('verified')
      await rename(temp,files[slot])
      hook('published')
      await directorySync(dir)
      ensure(same((await inspect(files[slot],slot)).meta,meta))
      hook('confirmed')
      generation=meta.generation
      room.durable=meta.tick
    }
    function save(){
      ensure(!closed)
      if(busy){queued=true;return busy}
      busy=(async()=>{
        try{
          do{queued=false;await publish()}while(queued&&room.durable!==w.tick)
          if(room.pause?.startsWith('Save'))room.pause=''
          return true
        }catch{
          room.pause='Save paused. Host can retry or export.'
          return false
        }finally{busy=null}
      })()
      return busy
    }
    if(!latest||repair||latest.legacy)ensure(await save(),repair?'Guest expedition repair failed. Preserve this directory.':'Initial save failed. Preserve this directory.')
    return {room,save,
      step(now){
        const committed=room.step(now)
        if(committed&&w.tick%50===0)void save()
        return committed
      },
      async exportTo(file){
        const raw=await encode(w)
        await decode(raw)
        await flush(file,raw)
      },
      async close(final=true){
        ensure(!closed)
        const ok=final?await save():await busy
        closed=true
        await release()
        return ok!==false
      }}
  }catch(e){await release();throw e}
}
