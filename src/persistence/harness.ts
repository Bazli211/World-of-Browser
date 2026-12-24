// The offline review page has its own entry point. It never opens Classic
// slots, starts a game on recovery failure, or advances a clock while loading.
import {createWorld,install,switchHero,tick,HZ} from '../engine.ts'
import type {World} from '../engine.ts'
import {bundled,spec,tile,gates} from '../regions.ts'
import {stageRegion} from '../generated.ts'
import {landscape} from '../landscape.ts'
import {encode,decode,FILE_LIMIT} from './codec.ts'
import {openVault} from './vault.ts'

// Same autonomous journey as the frozen E0 control. No scripted destination.
export function demo(seed=1,at=200,size=128){
  const w=createWorld(seed,'Arden',0,0),p=landscape(seed,size,size),map=structuredClone(bundled)
  install(w,bundled)
  map.id='wob.frontier'
  map.region={id:p.id,name:'Basin',biome:'forest',capacity:16,width:40,height:20,
    camps:[{x:5,y:10},{x:29,y:10}],species:[],pool:['wob.base:mossling'],
    layout:Array.from({length:20},(_,i)=>i===0||i===19?'#'.repeat(40):'#'+'.'.repeat(38)+'#')}
  map.requires[bundled.id]=1
  map.link.from=bundled.region.id
  map.link.exit={x:18,y:8}
  const stage=stageRegion(w,install(w,map),p,true)
  while(!stage.slice()){}
  stage.commit()
  if(!switchHero(w,{name:'Kara',race:1,affinity:1},'auto'))throw Error('Cannot create demo')
  while(w.tick<at)tick(w)
  return w
}

function eventKey(w:World){
  return JSON.stringify([w.crowns,w.duels.length,w.civ.day,w.heroes.map(h=>
    [h.regionId,h.trip?.phase,h.notes?.visited[0],h.level,h.falls,h.kills])])
}

// A small read-only view of the retired hero. Never call the discovery,
// collision or movement systems from the preview.
function windowAround(w:World){
  const h=w.heroes[0],r=w.regions.find(r=>r.id===h.regionId)!
  const doors=gates(w.regions,r.id),rows=[]
  for(let y=h.y-4;y<=h.y+4;y++){
    let row=''
    for(let x=h.x-14;x<=h.x+14;x++){
      row+=h.x===x&&h.y===y?'@':doors.some(g=>g.x===x&&g.y===y)?'>':
        x<0||y<0||x>=r.width||y>=r.height?' ':tile(r,{x,y})
    }
    rows.push(row)
  }
  return rows.join('\n')
}
function mount(){
  type Vault=Awaited<ReturnType<typeof openVault>>
  type Copy=Awaited<ReturnType<Vault['read']>>
  type Writer=Awaited<ReturnType<Vault['takeover']>>
  const element=(id:string)=>document.getElementById(id)!
  const button=(id:string)=>element(id) as HTMLButtonElement
  const copies=element('copies') as HTMLSelectElement
  const file=element('data') as HTMLInputElement
  const review=element('review') as HTMLDialogElement
  const progress=element('progress') as HTMLProgressElement
  const say=(id:string,value:unknown)=>element(id).textContent=String(value)
  let vault:Vault|undefined,current:Copy|Writer|undefined,world:World|undefined
  let timer:number|undefined,saving=0,loading=false,abort:AbortController|undefined
  let failure='',saveError=false,confirm:(()=>Promise<void>)|undefined
  const writer=()=>current&&'save' in current?current:undefined
  function show(){
    const view=!!current&&!writer(),busy=loading||review.open,lock=busy||saving>0
    say('mode',loading?'Loading…':!vault?'Portable only':!vault.writable?'Quota full · Read only':view?'Read only':current?'IndexedDB · Writer':'IndexedDB ready')
    say('clock',world?.tick??'—')
    say('saved',current?.tick??'—')
    say('serial',current?.serial??'—')
    say('source',current?.source==='fallback'?'Recovered previous copy':current?'Latest verified':'')
    say('instance',current?.id??(vault?'Select a stored copy or load a demo.':'Storage unavailable. Keep a portable backup.'))
    say('condition',!world?'':saving?'Saving…':saveError?'Save failed':view?'Paused':world.tick!==current?.tick?'Unsaved':'Verified')
    if(world){
      const w=world,h=w.heroes[0]
      function name(id:string){const r=w.regions.find(r=>r.id===id);return r?spec(r).name:id}
      say('terrain',windowAround(w))
      say('goal',h.exploration.target?'Destination · '+name(h.exploration.target):h.trip?'Objective · '+(h.trip.survey?.label||h.trip.purpose):'No onward journey')
      const destination=h.journey?' → '+name(h.journey):h.trip?' · '+(h.trip.phase==='back'?'Returning':'Exploring'):''
      say('title','Seed '+w.seed+' · '+w.regions.length+' regions')
      say('journey',h.name+' · '+name(h.regionId)+' ('+h.x+', '+h.y+')'+destination)
    }
    say('message',failure)
    say('play',timer?'Pause':'Run at 10 Hz')
    button('play').disabled=busy||!world||view
    button('step').disabled=button('play').disabled||!!timer
    button('save').disabled=busy||!writer()
    button('export').disabled=busy||!world
    button('fork').disabled=lock||!vault?.writable||!world
    copies.disabled=button('read').disabled=lock||!copies.value
    button('take').disabled=lock||!vault?.writable||!view||copies.value!==current?.id
    button('demo').disabled=button('import').disabled=lock
  }
  function stop(){
    clearInterval(timer)
    timer=undefined
  }
  async function load(task:(opts:{signal:AbortSignal,progress:(a:number,b:number)=>void})=>Promise<void>,cancel=true){
    if(loading||saving)return
    stop()
    loading=true
    failure=''
    abort=new AbortController()
    progress.removeAttribute('value')
    element('loading').hidden=!cancel
    show()
    try{
      await task({signal:abort.signal,progress:(n,total)=>{progress.max=total;progress.value=n}})
    }catch(err){
      failure=abort.signal.aborted?'Cancelled.':'Cannot open copy. '+String(err)+' Try another checkpoint or import a backup.'
    }finally{
      loading=false
      abort=undefined
      element('loading').hidden=true
      show()
    }
  }
  function activate(w:World,copy?:Copy|Writer){
    if(copy&&'selected' in copy&&!copy.selected)throw Error('Another tab changed the selection.')
    world=w
    current=copy
    saveError=false
    if(copy){
      if(!Array.from(copies.options).some(o=>o.value===copy.id))copies.add(new Option(copy.id,copy.id))
      copies.value=copy.id
    }
  }
  const unsaved=()=>world&&(saveError||world.tick!==current?.tick)
  async function preview(raw:string,opts:Parameters<Parameters<typeof load>[0]>[0]){
    const draft=vault?.writable?await vault.preview(raw,opts):undefined
    const w=draft?.world??await decode(raw,opts)
    opts.signal.throwIfAborted()
    say('preview',w.worldId+' · Tick '+w.tick+' · Classic · '+w.content.join(', ')+'. '+
      (draft?'This creates an independent checkpoint.':'Portable only. Export changes before closing.')+
      (unsaved()?' Unsaved progress in this tab will be discarded.':''))
    confirm=async()=>{
      const copy=await draft?.confirm()
      activate(copy?.world??w,copy)
    }
    review.showModal()
  }
  async function save(){
    const session=writer()
    if(!session||!world||loading)return
    saving++
    show()
    try{
      const receipt=await session.save(world)
      saveError=false
      failure=receipt.cleanupPending?'Saved. Storage cleanup will retry.':''
    }catch(err){
      stop()
      saveError=true
      failure='Unsaved. '+String(err)+' Export this copy before switching. You can continue in memory.'
    }finally{saving--;show()}
  }
  function advance(){
    if(!world||loading)return
    try{
      const before=eventKey(world)
      tick(world)
      if(writer()&&!saveError&&(world.tick%(HZ*5)===0||eventKey(world)!==before))void save()
    }catch(err){stop();failure=String(err)}
    show()
  }
  function pause(){stop();if(unsaved()&&!saveError)void save();show()}
  button('play').onclick=()=>{if(timer)pause();else{timer=window.setInterval(advance,1000/HZ);show()}}
  button('step').onclick=advance
  button('save').onclick=save
  button('abort').onclick=()=>abort?.abort()
  button('read').onclick=()=>{
    if(unsaved()&&!window.confirm('Discard unsaved progress in this tab?'))return
    return load(async opts=>{
      const copy=await vault!.read(copies.value,opts)
      opts.signal.throwIfAborted()
      activate(copy.world,copy)
    })
  }
  button('take').onclick=()=>load(async opts=>{
    const session=await vault!.takeover(current!.id,opts)
    activate(session.world,session)
  },false)
  copies.onchange=show
  button('fork').onclick=()=>load(async opts=>preview(await encode(world!),opts))
  button('demo').onclick=()=>load(async opts=>preview(await encode(demo()),opts))
  button('import').onclick=()=>file.click()
  file.onchange=()=>{
    const data=file.files?.[0]
    file.value=''
    if(data)return load(async opts=>{
      if(data.size>FILE_LIMIT)throw Error('File too large')
      const raw=new TextDecoder('utf-8',{fatal:true}).decode(await data.arrayBuffer())
      await preview(raw,opts)
    })
  }
  button('confirm').onclick=()=>{
    const action=confirm
    review.close()
    if(action)return load(action,false)
  }
  review.onclose=()=>{confirm=undefined;show()}
  button('cancel').onclick=()=>review.close()
  button('export').onclick=async()=>{
    if(!world)return
    const at=world.tick
    try{
      const raw=await encode(world)
      const link=document.createElement('a')
      link.download='expedition-'+at+'.json'
      link.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}))
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    }catch(err){failure='Cannot export. '+String(err);show()}
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&timer)pause()})
  return load(async opts=>{
    vault=await openVault()
    const selected=await vault.selected()
    for(const id of await vault.list())copies.add(new Option(id,id))
    if(selected){
      if(Array.from(copies.options).some(o=>o.value===selected))copies.value=selected
      const copy=await vault.read(selected,opts)
      opts.signal.throwIfAborted()
      activate(copy.world,copy)
    }
  })
}

export const ready=typeof document==='undefined'?undefined:mount()
