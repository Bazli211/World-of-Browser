// A Standard session owns a detached generated world and, optionally, a writer.
// No Classic slots are opened here. Imports and new expeditions always fork.
import { prepareFrontier } from './frontier.ts'
import { encode, decode, FILE_LIMIT } from './persistence/codec.ts'
import { openVault } from './persistence/vault.ts'
import { player } from './engine.ts'
import { ensure } from './regions.ts'
import type { World } from './engine.ts'

type Store=Awaited<ReturnType<typeof openVault>>
type Writer=Awaited<ReturnType<Store['takeover']>>
export function campbook(status:(s:string)=>void,strict=false){
  let db:Store|undefined,writer:Writer|undefined,task:Promise<boolean>|undefined
  let busy=false,failed=false,upgraded=false
  const ready=openVault(strict?'wob-runes-v1':'wob-standard-v1').then(v=>db=v,()=>undefined)
  const compatible=w=>ensure(!!w.progression===strict,'Choose '+(strict?'ordinary Standard':'Runescript')+' on the title screen to open this file.')
  // Decode at most four worlds at a time, sequentially. A broken copy must
  // not hide healthy ones. A fresh read still precedes any writer takeover.
  async function list(offset=0){
    await ready
    const all=db?(await db.list()).reverse():[]
    const copies=[]
    for(const id of all.slice(offset,offset+4)){
      try{
        const {world,tick,source,upgrade}=await db!.read(id)
        const label=player(world).name+(strict?' · Runescript':' · Standard')+' · '+world.regions[1].width+'² · Seed '+world.seed+' · Tick '+tick+(source==='fallback'?' · Recovered':'')+(upgrade?' · Pre-upgrade original':'')
        copies.push({id,label})
      }catch{copies.push({id,label:'Unreadable · inspect copy'})}
    }
    return {copies,more:offset+4<all.length}
  }
  async function activate(raw:string,ask:boolean,signal?:AbortSignal,upgrade=false){
    await ready
    const draft=db?.writable?await db.preview(raw,{signal}):undefined
    const world=draft?.world??await decode(raw,{signal})
    signal?.throwIfAborted()
    compatible(world)
    if(ask&&!confirm('Open a separate copy of '+player(world).name+' at tick '+world.tick+'? Your existing worlds are kept. Other roaming heroes, including a former guest, act autonomously.'))return
    let next:Writer|undefined
    if(draft){
      try{next=await draft.confirm()}catch{
        signal?.throwIfAborted()
        if(!confirm('Local checkpoint unavailable. Play in memory and keep progress by exporting a file?'))return
      }
      if(next)ensure(next.selected,'Another tab selected a different world. Open the saved copy from Worlds.')
    }else if(!confirm('Local storage unavailable. Export a file before closing to keep your progress. Continue?'))return
    upgraded=!!next&&(upgrade||ask&&JSON.parse(raw).manifest.schemas.simulation===3)
    writer=next;failed=false
    return next?.world??world
  }
  async function resume(id:string){
    await ready
    ensure(db,'Storage unavailable. Use a portable file.')
    const view=await db.read(id)
    compatible(view.world)
    const h=player(view.world)
    const info=h.name+' · Lv. '+h.level+' · Seed '+view.world.seed+' · Tick '+view.tick
    const warning=view.source==='fallback'?'Recovered an older checkpoint. Export a backup. ':''
    if(view.upgrade)return activate(view.raw,true,undefined,true)
    if(!db.writable){
      if(!confirm(warning+info+' — Storage full. Open in memory and export changes?'))return
      writer=undefined;failed=false
      return view.world
    }
    if(!confirm(warning+info+' — Take control? Other tabs playing this copy will lose write access.'))return
    const next=await db.takeover(id)
    ensure(next.selected,'Another tab has control.')
    writer=next;failed=false
    return next.world
  }
  async function create(seed:number,size:number,name:string,race:number,element:number,progress:(s:string)=>void,signal?:AbortSignal){
    progress("Drawing Basin…")
    if(signal?.aborted)return
    const {stage,finish}=prepareFrontier(seed,size,name,race,element,false,'encounters',strict)
    let last=performance.now()
    while(!stage.slice()){
      if(signal?.aborted)return
      if(performance.now()-last>8){
        progress(stage.status)
        await new Promise(resolve=>setTimeout(resolve,0))
        last=performance.now()
      }
    }
    progress('Verifying your first checkpoint…')
    if(signal?.aborted)return
    try{return await activate(await encode(finish()),false,signal)}
    catch(e){if(!signal?.aborted)throw e}
  }
  async function load(file:File){
    ensure(file.size<=FILE_LIMIT,'That file exceeds the portable save limit.')
    return activate(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()),true)
  }
  function save(w:World,retry=false):Promise<boolean>{
    if(!writer||failed&&!retry){
      status(writer?'Unsaved · retry or export':'Portable only · export')
      return Promise.resolve(false)
    }
    const current=writer
    status('Saving · '+w.tick)
    const request=current.save(w).then(receipt=>{
      if(current===writer&&task===request){
        failed=false
        status('Saved · '+receipt.tick+(receipt.cleanupPending?' · cleanup pending':''))
      }
      return true
    },()=>{
      if(current===writer&&task===request){failed=true;status('Unsaved · retry or export')}
      return false
    })
    task=request
    return request
  }
  return {get upgraded(){const value=upgraded;upgraded=false;return value},save,list,load,resume,create,encode,
    get busy(){return busy},
    async run(job:()=>Promise<void>,error:(s:string)=>void){
      if(busy)return
      busy=true
      try{await task;await job()}catch(e){error(e instanceof Error?e.message:String(e))}
      finally{busy=false}
    }}
}
