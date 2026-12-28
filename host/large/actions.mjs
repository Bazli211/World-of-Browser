import {motion,observeWalk,resetWalk} from './walk.mjs'
import {signpost} from '../../src/frontier.ts'
import {command,tick,region} from '../../src/engine.ts'
import {duelFor,ring} from '../../src/arena.ts'
import {gates} from '../../src/regions.ts'
import {visible} from './pages.mjs'
import {context} from './view.mjs'
import {exact,natural,requireThat} from './schema.mjs'

const cmdPattern=/^(?:guard|power|burst|trial|buy|sell|forge:[0-2]|drink|contract|abandon|pact|fury|ward|(?:learn:|slot:[0-3]:|cast:[0-2]:)[a-z][a-z0-9.-]*:[a-z0-9-]+)$/
// A held movement sample never implies consent to pay for a technique.
function spell(cmd){
  const guide=/^guide:([1-9]\d{0,14}):([123])$/.exec(cmd)
  if(guide)return {guide:+guide[1],pivot:+guide[2]}
  const cast=/^(burst|cast:([0-2]):(wob\.runes:[a-z-]+))(?:@([0-3])(?:,([1-3]),(-?1)|,([1-9]\d?\.[1-9]\d{0,14}\.[0-2]))?)?$/.exec(cmd)
  if(!cast)return
  const action=cast[1]==='burst'?{burst:true}:{slot:+cast[2],expected:cast[3]}
  if(cast[4]!==undefined)action.aim={dir:+cast[4],...(cast[5]?{pivot:+cast[5],turn:+cast[6]}:cast[7]?{mark:cast[7]}:{})}
  return action
}
function sample(input,standard){
  const numbered=standard&&input?.a?.goal&&Object.hasOwn(input,'walk')
  if(numbered)requireThat(natural(input.walk)&&input.walk>0)
  requireThat(exact(input,numbered?'n ctx a walk':'n ctx a')&&natural(input.n)&&input.n>0&&natural(input.ctx))
  const {a}=input
  if(exact(a,'dx dy attack'))requireThat(Number.isInteger(a.dx)&&Number.isInteger(a.dy)&&Math.abs(a.dx)+Math.abs(a.dy)<=1&&typeof a.attack==='boolean')
  else if(exact(a,'goal'))requireThat(exact(a.goal,'x y')&&natural(a.goal.x)&&natural(a.goal.y))
  else if(exact(a,'travel'))requireThat(typeof a.travel==='string'&&a.travel.length<80)
  else requireThat(exact(a,'prey life')&&natural(a.prey)&&natural(a.life))
}
function allowed(v,a){
  if(a.goal)return visible(v.area,v.entities['h'+v.self.id],a.goal)
  if(a.travel!==undefined)return !!v.gates?.some(g=>g.to===a.travel)
  if(a.prey!==undefined)return v.entities['b'+a.prey]?.life===a.life
  return true
}
// Inspect everything before changing either queue. Only the controller can
// acknowledge its own issued view. A stale action never acquires a new target.
export function admit(room,s,m,now){
  const {input,order}=m
  const seen=[s.pending,s.base].find(p=>p?.rev===m.rev)?.view
  let head,result=null
  if(order!==null){
    requireThat(exact(order,'seq ctx rev cmd')&&natural(order.rev)&&order.rev>0&&natural(order.ctx)&&
      natural(order.seq)&&order.seq>0&&typeof order.cmd==='string'&&order.cmd.length<100&&(cmdPattern.test(order.cmd)||room.w.progression&&spell(order.cmd)))
    const {seq,cmd,rev,ctx}=order
    const key=JSON.stringify([seq,cmd,rev,ctx])
    const old=s.history.find(o=>o.seq===seq)??(s.head?.seq===seq?s.head:null)
    if(old){
      requireThat(old.key===key,409,'Sequence conflict')
      result=old.result??null
    }else if(seq<=s.ack)result={seq,status:'resync'}
    else{
      requireThat(seq===s.ack+1,409,'Sequence gap')
      const match=cmd.split('@')[0].match(/^cast:(\d):(.+)$/)
      const observed=seen&&rev===m.rev&&seen.ctx===ctx&&ctx===s.ctx&&
        (!cmd.startsWith('forge:')||!seen.self.workshop.reason&&seen.self.workshop.rank===Number(cmd[6]))&&
        (!match||seen.self.build.slots[+match[1]]===match[2])
      head={seq,key,cmd,gen:s.gen,anchor:observed?context(room.w,room.w.heroes[s.id-1]):null}
    }
  }
  if(input!==null){
    sample(input,room.standard)
    if(input.n>s.sample&&seen&&input.ctx===s.ctx&&seen.ctx===s.ctx){
      if(input.a.goal)requireThat(Object.hasOwn(input,'walk')===(room.standard&&!seen.area.arena))
      motion(s,input,now,allowed(seen,input.a))
      s.sample=input.n
    }
  }
  if(head)s.head=head
  return result??s.history.at(-1)?.result??null
}
function held(room,s,now){
  if(!s.held||now>=s.held.until)return {}
  const a=s.held.a,w=room.w,h=w.heroes[s.id-1],r=region(w,h)
  if(a.goal){
    // The reserved hero stays on the world map while the fighter moves in the ring.
    const duel=duelFor(w,h)
    const focus=duel?duel.fighters.find(f=>f.id===s.id):h
    if(duel)requireThat(focus&&duel.fighters.length===2&&duel.fighters[0].id!==duel.fighters[1].id&&
      visible(ring,focus,focus),503,'Invalid trial position')
    if(!visible(duel?ring:r,focus,a.goal))return {}
  }
  if(a.travel&&!gates(w.regions,r.id).some(g=>g.to===a.travel&&visible(r,h,g)))return {}
  if(a.prey!==undefined){
    const b=r.beasts[a.prey]
    if(!b||b.spawn||room.lives.get(r.id)[b.id]!==a.life||!visible(r,h,b))return {}
    return {prey:b.id}
  }
  return {...a}
}
function prepare(draft,s,a){
  const h=draft.heroes[s.id-1],order=s.head
  if(!order)return ()=>false
  if(draft.progression){
    const action=spell(order.cmd)
    if(action||order.cmd.startsWith('cast:')){delete a.attack;delete a.prey}
    if(s.gen!==order.gen||order.anchor!==context(draft,h))return ()=>false
    if(action){
      const st=h.soul,seq=st.seq,c=st.pending
      if(action.guide){
        if(c?.seq!==action.guide||c.aim.pivot!==action.pivot||c.guided)return ()=>false
        a.guide=action.guide
        return ()=>c.guided
      }
      if(action.slot!==undefined&&h.build.slots[action.slot]!==action.expected)return ()=>false
      Object.assign(a,action)
      return ()=>st.seq===seq+1
    }
    if(order.cmd.startsWith('cast:'))return ()=>false
  }
  if(order.anchor!==context(draft,h))return ()=>false
  const cmd=order.cmd
  if(cmd.startsWith('forge:')&&s.gen!==order.gen)return ()=>false
  if(cmd==='burst'){
    const f=duelFor(draft,h)?.fighters.find(o=>o.id===h.id)
    const before=f?f.pulse:h.burst
    a.burst=true
    return ()=>before!==(f?f.pulse:h.burst)
  }
  if(cmd.startsWith('cast:')){
    const slot=+cmd[5],id=cmd.slice(7),before=h.build.ready[id]
    if(h.build.slots[slot]!==id)return ()=>false
    a.slot=slot
    return ()=>before!==h.build.ready[id]
  }
  const ok=command(draft,h,cmd)
  if(ok&&cmd==='trial'&&duelFor(draft,h))for(const k of Object.keys(a))delete a[k]
  return ()=>ok
}
export function transact(room,now){
  const {w,seats}=room
  const actions=seats.map(s=>held(room,s,now))
  const prior=seats.map(s=>context(w,w.heroes[s.id-1]))
  const dead=w.regions.map(r=>r.beasts.filter(b=>b.spawn).map(b=>b.id))
  const inputs=new Map([[4,actions[1]]]),all=new Map(),arena=new Map()
  let outcomes
  inputs.prepare=draft=>{
    outcomes=seats.map((s,i)=>prepare(draft,s,actions[i]))
  }
  inputs.observe=(id,effects)=>all.set(id,effects)
  inputs.arena=(d,start)=>{
    if(start)return arena.set(d.faction,d.fighters.map(f=>({...f})))
    const before=arena.get(d.faction),local=[]
    d.fighters.forEach((f,i)=>{
      const prev=before[i]
      if(prev.pulse!==f.pulse||prev.cast!==f.cast)local.push({x:f.x,y:f.y,kind:prev.pulse!==f.pulse?'burst':'cast'})
      if(prev.hp!==f.hp)local.push({x:f.x,y:f.y,kind:'hit'})
    })
    arena.set(d.faction,local)
  }
  let walks
  if(seats.some(s=>s.walk))inputs.finish=draft=>{
    walks=seats.map((s,i)=>s.walk&&prior[i]===context(draft,draft.heroes[s.id-1])?
      observeWalk(draft,s,now):null)
  }
  // No externally visible publication until the engine commits.
  tick(w,actions[0],inputs)
  room.lastEffects=[...all]
  w.regions.forEach((r,i)=>{
    const lives=room.lives.get(r.id)
    for(const id of dead[i])if(!r.beasts[id].spawn)lives[id]++
  })
  seats.forEach((s,i)=>{
    if(s.head){
      const {seq,key}=s.head
      const result={seq,status:outcomes[i]()?'applied':'rejected',tick:w.tick}
      s.history.push({seq,key,result})
      if(s.history.length>32)s.history.shift()
      s.ack=seq
      s.head=null
    }
    const h=w.heroes[s.id-1],d=duelFor(w,h)
    if(room.standard&&!d)signpost(region(w,h),h,i===1)
    if(prior[i]!==context(w,h)){
      resetWalk(s)
      s.ctx++
      s.held=s.base=s.pending=s.parts=null
      s.events=[]
      return
    }
    if(walks?.[i])Object.assign(s,walks[i])
    if(!s.gen)return
    const effects=d?arena.get(d.faction):all.get(h.regionId)
    for(const e of effects??[]){
      if(!d&&!visible(region(w,h),h,e))continue
      s.events.push({i:++s.cursor,t:w.tick,ctx:s.ctx,x:e.x,y:e.y,kind:e.kind})
      if(s.events.length>64)s.events.shift()
    }
  })
}
