// Load before the engine in an isolated Node process. Staged rows are immutable
// snapshots of draft events. Nothing leaves this function on a rejected tick.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {listen} from '../forge/ledger.mjs'
import {hear} from '../runes/watch.mjs'

const instrument={
  'engine.ts':[
    ['if(step)return step // @basin','if(step){globalThis.__field?.("shop",r,h,step);return step} // @basin'],
    ['return quiet // @basin','return (globalThis.__field?.("quiet",r,h),quiet) // @basin'],
    ['if(r.clock%24!==h.id%24)return {}','if(r.clock%24!==h.id%24){globalThis.__field?.("quiet",r,h);return {}}'],
    ['if(b)impact(w,r,b,h,fx,false,bolt.origin)',
      'if(b){globalThis.__field?.("impact",r,h,{target:b.id,intended:bolt.target,launch:h.cooldown-6});impact(w,r,b,h,fx,false,bolt.origin)}'],
    ['victim.hp-=n','globalThis.__field?.("hurt",r,victim,{attacker:b.id,damage:n});victim.hp-=n']
  ],
  'runefield.ts':[
    ['execute(w,r,h,a,fx)','globalThis.__field?.("intent",r,h,{auto,action:a});execute(w,r,h,a,fx);globalThis.__field?.("step",r,h)'],
    ['guards.set(h,b)','globalThis.__field?.("defend",r,h,{target:b.id});guards.set(h,b)'],
    ['r.bolts.push(','globalThis.__field?.("launch",r,h,{target:target.id});r.bolts.push(']
  ]
}
registerHooks({load(url,context,next){
  const result=next(url,context),marks=instrument[url.split('/src/')[1]]
  if(!marks)return result
  let source=String(result.source)
  for(const [anchor,code] of marks){
    assert.equal(source.split(anchor).length,2,anchor)
    source=source.replace(anchor,code)
  }
  return {...result,source}
}})

export function observed(tick,world,input={},guests=new Map(),only=0){
  const rows=[],current=new Map()
  const emit=(kind,r,h,extra={})=>{
    if(only&&h.id!==only)return
    const s=h.soul
    if(!s)return
    const row={kind,seed:world.seed,t:world.tick+1,region:r.id,clock:r.clock,id:h.id,
      origin:h.homeCamp,persona:h.persona,controller:guests.has(h.id)?'guest':h.mode,
      x:h.x,y:h.y,hp:h.hp,ore:h.ore,rank:h.reinforcement,channel:s.channel,cooldown:h.cooldown,
      seq:s.seq,pending:s.pending?.id,move:h.move,falls:h.falls,...extra}
    if(kind==='intent'){
      row.action=structuredClone(extra.action)
      row.reason=h.soul.pending?'pending':h.trip?'expedition':extra.action.travel?'gate':
        extra.action.prey!==undefined?'hunt':extra.action.goal?'goal':extra.action.attack?'attack':
        current.get(h.id)?.kind==='shop'?'shop':current.get(h.id)?.kind==='quiet'?'quiet':'hold'
    }
    rows.push(row)
    current.set(h.id,row)
  }
  assert.equal(globalThis.__field,undefined)
  globalThis.__field=emit
  listen((kind,w,r,h,before,prior,ok,b)=>{
    if(kind==='wound')return
    if(kind==='reward')emit(kind,r,h,{before,goldBefore:prior,xp:ok,target:b.id})
    else if(kind==='turn')emit(kind,r,h)
    else emit(kind,r,h,{before,prior,ok})
  })
  hear((kind,h,seq,n,node)=>{
    const context=current.get(h.id)
    if(context)rows.push({...context,kind,seq,n,node,channel:h.soul.channel,mastery:h.mastery})
  })
  try{
    const effects=tick(world,input,guests)
    for(const row of rows)row.endHP=world.heroes[row.id-1].hp
    return {rows,effects}
  }finally{
    delete globalThis.__field
    hear(()=>{})
    listen()
  }
}
