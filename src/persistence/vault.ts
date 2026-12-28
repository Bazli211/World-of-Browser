// Generated saves only. Neither timesteps nor identities depend on storage,
// wall time, tab count, publication order or local UUIDs.
import type {World} from '../engine.ts'
import type {Database} from './database.ts'
import {IndexedStore} from './database.ts'
import {encode,decode,digest,recognize} from './codec.ts'

type Rows=Map<string,string>
type Options=Parameters<typeof decode>[1]
type Hook=(phase:string,id:string)=>void|Promise<void>
type Receipt={tick:number,serial:number,writes:number,cleanupPending:boolean,source:string}
type RecordFile={hash:string}
type Packet={manifest:{schemas:{simulation:number},version:number,worldId:string,tick:number,files:RecordFile[]},checksum:string,bodies:string[]}
type Root=Omit<Packet,'bodies'>&{schema:number,id:string,serial:number,slot:number,refs:string[],hash:string}
type Fence={head:string|undefined,high:number,root?:Root,raw?:string,staging?:string}
const json=JSON.stringify
const uuid=()=>crypto.randomUUID()
const validId=(id:string)=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)
const check=(ok:unknown,message='Stale writer or damaged checkpoint')=>{if(!ok)throw Error(message)}
const rootKey=(id:string,slot:number)=>id+'/root/'+slot
const bodyKey=(id:string,k:string)=>typeof k==='string'&&k.startsWith(id+'/body/')&&validId(k.slice(id.length+6))
const entry=(id:string)=>'@id/'+id

// Invalid bytes on a successful read can be classified as damage. Storage
// errors, failed digest operations and incompatible decoders must propagate.
async function physical(rows:Rows,id:string,slot:number,key=rootKey(id,slot)){
  const text=rows.get(key)
  if(typeof text!=='string'||text.length>512000)return
  let r:Root
  try{r=JSON.parse(text)}catch{return}
  if(r?.schema>1)throw new DOMException('Unknown checkpoint schema','NotSupportedError')
  if(!r||r.id!==id||r.slot!==slot||r.schema!==1||!Number.isSafeInteger(r.serial)||r.serial<1||!r.manifest)return
  const {hash,...meta}=r
  let header:string
  try{header=json(meta)}catch{return} // excessively deep, damaged local header
  if(await digest(header)!==hash||await digest(json(r.manifest))!==r.checksum)return
  recognize(r.manifest)
  if(!Array.isArray(r.refs)||!Array.isArray(r.manifest.files)||!r.refs.length||
    r.refs.length!==r.manifest.files.length||r.refs.length>65)return
  const bodies:string[]=[]
  for(const [i,ref] of r.refs.entries()){
    const value=rows.get(ref)
    if(typeof ref!=='string'||!ref.startsWith(id+'/body/')||typeof value!=='string'||value.length>512000||
      await digest(value)!==r.manifest.files[i]?.hash)return
    bodies.push(value)
  }
  return {root:r,raw:json({manifest:r.manifest,checksum:r.checksum,bodies})}
}

// A stage can outlive its tab. Only exclusive records are disposable.
// Bind the claim to both exact headers (even a truncated one), independent of
// the writer epoch. Publication consumes the claim in the same transaction.
type Stage=Root&{basis:string,owned:number[]}
const basisOf=(rows:Rows,id:string)=>digest(json([0,1].map(i=>rows.get(rootKey(id,i)))))
async function abandoned(rows:Rows,id:string,slot:number,basis:string){
  const keys=new Set<string>()
  if(!rows.has(id+'/stage'))return keys
  const prior=await physical(rows,id,slot,id+'/stage')
  if(!prior)return keys
  const {refs,owned,basis:then}=prior.root as Stage
  if(then!==basis||!Array.isArray(owned)||owned.length>refs.length)return keys
  for(const i of owned){
    if(!Number.isInteger(i)||i<0||i>=refs.length)return new Set<string>()
    if(!validId(refs[i].slice((id+'/body/').length)))return new Set<string>()
    keys.add(refs[i])
  }
  // A reference wins over a conflicting ownership claim, even if a
  // different body is missing. Unreadable headers are bound by basis.
  for(const slot of [0,1]){
    const raw=rows.get(rootKey(id,slot))
    if(!raw)continue
    let refs
    try{refs=JSON.parse(raw)?.refs}catch{continue}
    if(Array.isArray(refs))for(const key of refs)keys.delete(key)
  }
  return keys
}

// No active stage: a displaced generation may have missed its final cleanup.
// First rule out surplus using just the two reference lists. Only the slow
// path hashes and reconstructs both worlds. Never authorize work from fallback.
async function displaced(rows:Rows,id:string,epoch:string,s:Fence,validated?:Rows){
  // Exact snapshot equality preserves the earlier semantic checks.
  if(validated)same(rows,validated,id)
  const none=new Set<string>(),current=s.root
  if(!current||rows.has(id+'/stage')||s.high!==current.serial||
    s.head!==json({id,epoch,serial:current.serial,hash:current.hash}))return none
  const other=1-current.slot,header=rows.get(rootKey(id,other))
  if(!header||header.length>512000)return none
  let old:Root
  try{old=JSON.parse(header)}catch{return none}
  if(!Array.isArray(old?.refs)||old.refs.length>65)return none
  const keep=new Set([...current.refs,...old.refs])
  const unused=new Set<string>()
  for(const key of rows.keys()){
    if(bodyKey(id,key)){
      if(!keep.has(key))unused.add(key)
    }else if(key!==id+'/head'&&key!==rootKey(id,0)&&key!==rootKey(id,1))return none
  }
  if(!unused.size)return none
  const a=await physical(rows,id,current.slot),b=await physical(rows,id,other)
  if(!a||!b||a.raw!==s.raw||b.root.serial>=current.serial||
    b.root.manifest.worldId!==current.manifest.worldId||b.root.manifest.tick>current.manifest.tick)return none
  for(const {root,raw} of [a,b]){
    if(Object.keys(root).sort().join()!=='checksum,hash,id,manifest,refs,schema,serial,slot'||
      !root.refs.every(k=>bodyKey(id,k))||new Set(root.refs).size!==root.refs.length)return none
    if(validated)continue
    try{await decode(raw)}catch(e){
      if(e instanceof DOMException)throw e
      return none
    }
  }
  return unused
}

async function inspect(rows:Rows,id:string){
  const found=await Promise.all([0,1].map(slot=>physical(rows,id,slot)))
  const best=found.sort((a,b)=>(b?.root.serial??0)-(a?.root.serial??0))[0]
  if(!best)throw Error('No complete checkpoint. Preserve this instance and import a backup.')
  const head=rows.get(id+'/head')
  let high=best.root.serial,recovered=true
  if(head){
    let info
    try{info=JSON.parse(head)}catch{}
    if(info?.id===id&&validId(info.epoch)&&Number.isSafeInteger(info.serial)&&info.serial>=high){
      high=info.serial
      recovered=high!==best.root.serial||info.hash!==best.root.hash
    }
  }
  return {...best,found,head,high,source:recovered?'fallback':'latest'}
}

// Equality includes both roots, their bodies and any staging work since the
// snapshot. A takeover changes the head even for equal ticks and equal serials.
function same(rows:Rows,snapshot:Rows,id:string){
  for(const [k,v] of snapshot)check(rows.get(k)===v)
  for(const k of rows.keys())if(k.startsWith(id+'/'))check(snapshot.has(k))
}
function fence(rows:Rows,id:string,s:Fence){
  check(rows.get(id+'/head')===s.head)
  if(s.root){
    const {manifest,checksum,refs,slot}=s.root
    check(rows.get(rootKey(id,slot))===json(s.root)&&
      json({manifest,checksum,bodies:refs.map(k=>rows.get(k))})===s.raw)
  }else check(!rows.size,'Instance already exists')
}

export class Vault {
  writable=true
  db:Database
  hook:Hook
  constructor(db:Database,hook:Hook=()=>{}){this.db=db;this.hook=hook}
  close(){this.db.close()}
  selected(){return this.db.run('@',false,m=>m.get('@selected'))}
  list(){return this.db.run('@',false,m=>[...m.keys()].filter(k=>k.startsWith('@id/')&&validId(k.slice(4))).map(k=>k.slice(4)))}

  private async phase<T>(name:string,id:string,work:()=>Promise<T>){
    await this.hook(name+':before',id)
    const result=await work()
    await this.hook(name+':after',id)
    return result
  }
  private snapshot(id:string){
    check(validId(id),'Invalid local instance')
    return this.db.run(id+'/',false,m=>m)
  }
  private async load(id:string,options?:Options){
    const rows=await this.phase('read',id,()=>this.snapshot(id))
    const state=await inspect(rows,id)
    let callbackFailed=false
    const observe=(done:number,total:number)=>{
      try{options?.progress?.(done,total)}catch(e){callbackFailed=true;throw e}
    }
    let reason:unknown
    for(const candidate of state.found)if(candidate){
      const {root,raw}=candidate
      try{
        const world=await decode(raw,{...options,progress:observe})
        const source=root===state.root?state.source:'fallback'
        const upgrade=root.manifest.schemas.simulation===3||root.manifest.version===0
        const view={id,world,raw:upgrade?await encode(world):raw,tick:world.tick,serial:root.serial,source,upgrade}
        return {view,state:{...state,root,raw},rows}
      }catch(error){
        // A semantically invalid, correctly checksummed candidate can still
        // fail validation. A cancellation or unknown version must stop here.
        if(error instanceof DOMException||callbackFailed||options?.signal?.aborted)throw error
        reason??=error
      }
    }
    throw reason
  }
  async read(id:string,options?:Options){return (await this.load(id,options)).view}

  // Reserve a UI request, independently of instance ownership. An older import
  // may finish and become available in the catalogue without stealing selection.
  private async intent(id:string){
    const token=uuid()
    await this.phase('intent',id,()=>this.db.run('@',true,m=>{m.set('@intent',token)}))
    return token
  }
  private async select(id:string,token:string,mutate:(m:Rows)=>void){
    try{
      return await this.phase('select',id,()=>this.db.run(id+'/',true,m=>{
        mutate(m)
        m.set(entry(id),token)
        const active=m.get('@intent')===token
        if(active)m.set('@selected',id)
        return active
      },true))
    }catch(error){
      // If completion notification was lost, confirm this exact request.
      return this.db.run('@',false,m=>{
        if(m.get(entry(id))!==token)throw error
        return m.get('@selected')===id
      })
    }
  }

  async takeover(id:string,options?:Options){
    check(this.writable,'Storage read only')
    const token=uuid(),prior=await this.db.run('@',false,m=>m.get('@intent'))
    const {state,rows,view}=await this.load(id,options)
    check(!view.upgrade,'Upgrade into a new copy')
    const epoch=uuid(),head=json({id,epoch,serial:state.high,hash:state.root.hash})
    const selected=await this.select(id,token,m=>{
      options?.signal?.throwIfAborted()
      same(m,rows,id)
      check(m.get('@intent')===prior,'Superseded takeover')
      m.set('@intent',token)
      m.set(id+'/head',head)
    })
    return this.writer(id,epoch,{head,root:state.root,high:state.high,raw:state.raw},view.world,view.source,selected)
  }

  async preview(raw:string,options?:Options){
    const world=await decode(raw,options)
    const m=JSON.parse(raw).manifest
    const canonical=m.version===0||m.schemas.simulation===3?await encode(world):raw
    let used=false
    return {world,worldId:world.worldId,tick:world.tick,confirm:async()=>{
      check(this.writable,'Storage read only')
      check(!used,'Preview already confirmed')
      used=true
      options?.signal?.throwIfAborted()
      const id=uuid(),epoch=uuid(),token=await this.intent(id)
      const s:Fence={head:undefined,high:0}
      // Reconstruct from staged bytes. The caller may have changed the preview.
      try{
        const result=await this.commit(id,epoch,s,canonical,options)
        const selected=await this.select(id,token,m=>{
          options?.signal?.throwIfAborted()
          fence(m,id,s)
        })
        return this.writer(id,epoch,s,result.world,'latest',selected)
      }catch(error){
        // Delete only this unlisted attempt. An uncertain selection or an
        // already published copy is protected by the catalogue transaction.
        if(s.staging)try{
          await this.db.run(id+'/',true,m=>{
            if(m.has(entry(id))||m.get('@selected')===id)return
            if(m.get(id+'/stage')!==s.staging&&m.get(rootKey(id,1))!==s.staging)return
            for(const key of m.keys())if(key.startsWith(id+'/'))m.delete(key)
          },true)
        }catch{} // An interrupted cleanup must not obscure the primary error.
        throw error
      }
    }}
  }

  private writer(id:string,epoch:string,f:Fence,world:World,source:string,selected:boolean){
    type Waiter={resolve:(r:Receipt)=>void,reject:(e:unknown)=>void}
    type Pending={encoded:Promise<string>,waiters:Waiter[]}
    let active=false,pending:Pending|undefined
    const session={id,world,source,selected,raw:f.raw!,tick:world.tick,serial:f.root!.serial,
      save:(w:World)=>new Promise<Receipt>((resolve,reject)=>{
        // Capture before yielding. Coalesce pending durable writes and resolve
        // their callers with the actual tick that reached verified storage.
        const encoded=encode(w)
        encoded.catch(()=>{}) // superseded encodings may reject while queued
        const waiters=pending?.waiters??[]
        waiters.push({resolve,reject})
        pending={encoded,waiters}
        if(!active)void drain()
      })}
    const drain=async()=>{
      active=true
      while(pending){
        const task=pending
        pending=undefined
        try{
          const {receipt}=await this.commit(id,epoch,f,await task.encoded)
          Object.assign(session,{tick:receipt.tick,serial:receipt.serial,source:receipt.source,raw:f.raw})
          for(const waiter of task.waiters)waiter.resolve(receipt)
        }catch(e){
          for(const waiter of task.waiters)waiter.reject(e)
          const waiting=pending as Pending|undefined
          if(waiting)for(const waiter of waiting.waiters)waiter.reject(e)
          pending=undefined
        }
      }
      active=false
    }
    return session
  }

  private async commit(id:string,epoch:string,s:Fence,packet:string,options?:Options,retry?:Rows):Promise<{world:World,receipt:Receipt}>{
    const {manifest,checksum,bodies}:Packet=JSON.parse(packet)
    const before=await this.phase('prepare',id,()=>this.snapshot(id))
    fence(before,id,s)
    if(retry)same(before,retry,id)
    if(s.root)check(manifest.worldId===s.root.manifest.worldId&&manifest.tick>=s.root.manifest.tick,'Wrong world or older tick')
    const serial=s.high+1,slot=1-(s.root?.slot??0),stage=id+'/stage'
    check(Number.isSafeInteger(serial),'Checkpoint serial exhausted')
    // Reuse only exact byte matches. Even a damaged shared body is never
    // repaired in place. New bodies live at unique, immutable addresses.
    const byValue=new Map<string,string>()
    for(const [k,v] of before)if(bodyKey(id,k))byValue.set(v,k)
    const refs=bodies.map(v=>byValue.get(v)??id+'/body/'+uuid())
    const meta={schema:1,id,serial,slot,refs,manifest,checksum}
    const root={...meta,hash:await digest(json(meta))}
    const head=json({id,epoch,serial,hash:root.hash})
    const writes=refs.filter(ref=>!before.has(ref)).length
    const retire=new Set<string>()
    let stagedRoot:Root|Stage=root
    if(s.root){
      const basis=await basisOf(before,id)
      const previous=before.has(stage)?await abandoned(before,id,slot,basis):await displaced(before,id,epoch,s)
      // A reused surplus body becomes exclusive to this pending stage too.
      const owned=refs.flatMap((key,i)=>!before.has(key)||previous.has(key)?[i]:[])
      for(const key of previous)if(!refs.includes(key))retire.add(key)
      const pending={...meta,basis,owned}
      stagedRoot={...pending,hash:await digest(json(pending))}
    }
    s.staging=json(stagedRoot)
    const reclaim=async()=>{
      const clean=await this.phase('recheck',id,async()=>{
        const snapshot=await this.snapshot(id)
        fence(snapshot,id,s)
        const eligible=await displaced(snapshot,id,epoch,s,before)
        for(const key of retire)check(eligible.has(key)&&!refs.includes(key))
        return snapshot
      })
      await this.phase('reclaim',id,()=>this.db.run(id+'/',true,m=>{
        same(m,clean,id)
        fence(m,id,s)
        check(!m.has(stage))
        for(const key of retire)m.delete(key)
      }))
      for(const key of retire)clean.delete(key)
      // A fresh prepare must see precisely the committed remainder. The
      // original immutable packet survives any intervening simulation ticks.
      return this.commit(id,epoch,s,packet,options,clean)
    }
    // Real IndexedDB may charge for both sides of an atomic replacement.
    // Only complete, verified pairs with no stage qualify for pre-cleaning.
    if(this.db.separateReclaim&&!retry&&s.root&&!before.has(stage)&&retire.size)return reclaim()
    let quotaAbort=false
    try{
      await this.phase('stage',id,()=>this.db.run(id+'/',true,m=>{
        same(m,before,id)
        fence(m,id,s)
        for(const key of retire)m.delete(key)
        refs.forEach((ref,i)=>{
          check(!m.has(ref)||m.get(ref)===bodies[i],'Immutable body key collision')
          m.set(ref,bodies[i])
        })
        m.set(stage,json(stagedRoot))
      },false,()=>{quotaAbort=true}))
    }catch(error){
      // Only a confirmed storage abort can enter this path. Never retry
      // imports, lost receipts, or saves with an existing stage.
      if(!quotaAbort||retry||!s.root||before.has(stage)||!retire.size)throw error
      return reclaim()
    }
    const {staged,world}=await this.phase('verify',id,async()=>{
      const staged=await this.snapshot(id)
      if(s.root){
        fence(staged,id,s)
        check('basis' in stagedRoot&&await basisOf(staged,id)===stagedRoot.basis)
      }
      const candidate=await physical(staged,id,slot,stage)
      check(candidate?.root.hash===stagedRoot.hash,'Incomplete staging')
      const world=await decode(candidate!.raw,options)
      return {staged,world}
    })
    try{
      await this.phase('publish',id,()=>this.db.run(id+'/',true,m=>{
        options?.signal?.throwIfAborted()
        same(m,staged,id)
        m.set(rootKey(id,slot),json(root))
        m.set(id+'/head',head)
        m.delete(stage)
      }))
    }catch(error){
      // No retry on ambiguity. A new connection must see this exact root.
      const rows=await this.snapshot(id)
      if(rows.get(id+'/head')!==head)throw error
      check((await inspect(rows,id)).root.hash===root.hash)
    }
    const durable=await this.phase('receipt',id,async()=>{
      const rows=await this.snapshot(id)
      const best=await inspect(rows,id)
      check(rows.get(id+'/head')===head&&best.root.hash===root.hash,'Unverified publication')
      if(s.root)check((await physical(rows,id,s.root.slot))?.root.hash===s.root.hash,'Prior root damaged')
      return {rows,raw:best.raw}
    })
    const keep=new Set([...refs,...s.root?.refs??[]])
    Object.assign(s,{head,high:serial,root,raw:durable.raw})
    let cleanupPending=false
    try{
      await this.phase('cleanup',id,()=>this.db.run(id+'/',true,m=>{
        same(m,durable.rows,id)
        check(!m.has(stage))
        for(const k of m.keys())if(bodyKey(id,k)&&!keep.has(k))m.delete(k)
      }))
    }catch{cleanupPending=true}
    return {world,receipt:{tick:world.tick,serial,source:'latest',writes,cleanupPending}}
  }
}

export async function openVault(name='wob-generated',hook?:Hook){
  return probe(new IndexedStore(name),hook)
}
export async function probe(db:Database,hook?:Hook){
  const key='probe/'+uuid(),value=uuid()
  try{
    await db.run(key,true,m=>{m.set(key,value)})
    check(await db.run(key,false,m=>m.get(key))===value,'Storage read probe failed')
    await db.run(key,true,m=>{m.delete(key)})
    check(await db.run(key,false,m=>!m.has(key)),'Storage delete probe failed')
    return new Vault(db,hook)
  }catch(error){
    if(error instanceof DOMException&&error.name==='QuotaExceededError'){
      const vault=new Vault(db,hook)
      await vault.list()
      vault.writable=false
      return vault
    }
    db.close()
    throw error
  }
}
