// Instrument exactly the transaction and the full kill (including the boss ore).
// The engine never imports this module. Use one engine root per process.
import {pathToFileURL} from 'node:url'
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {engine} from './control.mjs'
const rank=h=>h.reinforcement??h.blade
let listener
export function listen(f){listener=f}
globalThis.__ledger=(...args)=>listener?.(...args)
registerHooks({load(url,context,next){
  const result=next(url,context)
  if(!url.endsWith('/src/engine.ts'))return result
  let source=String(result.source)
  const marks=[
    ['export function command(', 'export function command(w,h,cmd,...args){\nif(!listenerActive(cmd))return dispatch(w,h,cmd,...args)\nconst before=h.ore,level=h.reinforcement??h.blade\nconst ok=dispatch(w,h,cmd,...args)\nglobalThis.__ledger(cmd,w,region(w,h),h,before,level,!!ok)\nreturn ok\n}\nfunction listenerActive(cmd){return cmd==="forge"||cmd==="sell"||cmd==="buy"}\nfunction dispatch('],
    ['victim.hp-=n','globalThis.__ledger("wound",w,r,victim,n);victim.hp-=n'],
    ['const guardian=h.persona','globalThis.__ledger("turn",w,r,h);const guardian=h.persona'],
    ['sharedHunt(w,r,b,h)','const startOre=h.ore,startGold=h.gold,payout=(r.controller===h.faction?3:2)+(h.contract?.place===r.id&&h.contract.progress===2?12:0);sharedHunt(w,r,b,h)'],
    ['h.kills++;h.xp+=xp;reward(w,r,h)','h.kills++;h.xp+=xp;reward(w,r,h);globalThis.__ledger("reward",w,r,h,startOre,startGold,xp,b,payout)']
  ]
  for(const [find,insert]of marks){
    assert.equal(source.split(find).length,2,find)
    source=source.replace(find,insert)
  }
  return {...result,source}
}})
export function track(e,w){
  const buyers=new Map(),transactions=[],digest=createHash('sha256')
  const get=h=>{
    if(!buyers.has(h.id))buyers.set(h.id,{id:h.id,name:h.name,firstFunds:null,eligibleTurn:null,spent:[],turns:0,away:0,capped:0,duel:0,waiting:0,other:0})
    return buyers.get(h.id)
  }
  let recent=[]
  listen((action,state,r,h,before,prior,value,b,payout)=>{
    if(action==='wound')return
    const a=get(h),camp=e.atCamp(r,h)
    if(action==='turn'){
      a.turns++
      if(!camp)a.away++
      if(camp&&h.ore>=3&&rank(h)<3)a.eligibleTurn??=state.tick
      return
    }
    if(action==='reward'){
      const credit=Number(h.kills%2===0)+(b.boss?2:0)
      assert.equal(h.ore-before,credit)
      assert.equal(h.gold-prior,payout)
      recent.push([action,h.id,b.id,value,credit,h.gold-prior])
      return
    }
    if(action==='forge'){
      const ok=camp&&before>=3&&prior<3
      assert.equal(value,ok)
      assert.equal(h.ore,before-(ok?3:0))
      assert.equal(rank(h),prior+Number(ok))
      if(ok){
        a.spent.push(state.tick)
        const row={tick:state.tick,actor:h.id,role:h.mode,clock:r.clock,region:r.id,camp,action,ok,
          before,after:h.ore,from:prior,to:rank(h),cooldown:h.cooldown,rng:r.rng,events:recent}
        transactions.push(row)
      }
    }
    recent.push([action,h.id,before,h.ore,value])
  })
  function step(input={}){
    recent=[]
    for(const h of w.heroes){
      const a=get(h)
      if(rank(h)===3)a.capped++
      else if(h.ore>=3){
        if(e.duelFor(w,h))a.duel++
        else if(h.mode!=='auto')a.other++
        else if(h.regionId!==e.player(w).regionId&&(w.tick+1)%3)a.waiting++
      }
    }
    const fx=e.tick(w,input)
    for(const h of w.heroes)if(h.ore>=3)get(h).firstFunds??=w.tick
    if(recent.length||fx.length)digest.update(JSON.stringify([w.tick,recent,fx]))
    if(transactions.at(-1)?.tick===w.tick)transactions.at(-1).effects=fx
  }
  return {step,finish(){
    listen()
    return {seed:w.seed,transactions,actors:w.heroes.map(h=>({...get(h),ore:h.ore,rank:rank(h),kills:h.kills})),effects:digest.digest('hex')}
  }}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const e=await engine(process.argv[2])
  for(let i=0;i<8;i++){
    const w=e.createWorld(301+3*i,'Rowan',i%2,i>>1)
    assert(e.switchHero(w,{name:'Mira',race:1-i%2,affinity:0},'auto'))
    const t=track(e,w)
    for(let j=0;j<60000;j++)t.step()
    console.log(JSON.stringify(t.finish()))
  }
}
