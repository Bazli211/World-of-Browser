import {stamp,visible,neighborhood} from './pages.mjs'
const json=JSON.stringify
const valid=n=>Number.isSafeInteger(n)&&n>=0
function check(ok){if(!ok)throw Error('Resynchronize')}
const keys=o=>Object.keys(o).sort()
function summary(v){
  return stamp(json(keys(v).map(k=>[k,k==='pages'?keys(v.pages).map(id=>[id,v.pages[id].v]):
    k==='entities'?keys(v.entities).map(id=>[id,v.entities[id]]):v[k]])))
}
const dictionaries=['pages','entities']
export function changes(old,view){
  const out={}
  for(const k of Object.keys(view)){
    if(!dictionaries.includes(k)){
      if(json(view[k])!==json(old[k]))out[k]=view[k]
      continue
    }
    const from=old[k],to=view[k],edits=[]
    for(const id of new Set([...keys(from),...keys(to)])){
      const a=from[id],b=to[id]
      if(k==='pages'?a?.cells!==b?.cells:json(a)!==json(b))edits.push([id,k==='pages'?a?.v??null:!!a,b??null])
    }
    if(edits.length)out[k]=edits
  }
  return out
}
export function frame(s,view,tick,durable,events=[],result=null,notice=''){
  const old=s.base,delta=old&&old.view.ctx===view.ctx&&old.rev===s.rev
  return {b:s.binding,r:s.rev+1,t:tick,d:durable,a:s.ack,o:result,n:notice,f:events,
    base:delta?old.rev:null,v:delta?changes(old.view,view):view,h:summary(view)}
}
function validate(v,id,t,standard){
  const {area,entities,pages,self}=v,h=entities['h'+id]
  check(self.id===id&&valid(v.ctx)&&v.ctx>0&&h&&typeof area.id==='string'&&typeof area.arena==='boolean')
  if(standard&&v.nav!==null){
    const nav=v.nav
    check(nav&&!area.arena&&keys(nav).join(',')==='ctx,id,reason,status,tick')
    check(nav.ctx===v.ctx&&valid(nav.id)&&nav.id>0&&valid(nav.tick)&&nav.tick<=t)
    check(nav.status==='arrived'?nav.reason===null:nav.status==='stopped'&&
      ['occupied','closed','outside','blocked','expired'].includes(nav.reason))
  }else check(standard||!Object.hasOwn(v,'nav'))
  for(const n of [area.width,area.height])check(valid(n)&&n>0&&n<=1000)
  check(visible(area,h,h)&&keys(entities).length<=256)
  for(const k of keys(entities)){
    const e=entities[k]
    check(/^[hb]\d+$/.test(k)&&visible(area,h,e)&&valid(e.hp)&&typeof e.name==='string')
    if(k[0]==='b')check(!area.arena&&valid(e.life))
  }
  const expected=area.arena?[]:neighborhood(area,h)
  check(expected.length===keys(pages).length)
  for(const p of expected){
    const page=pages[p.key]
    check(typeof page?.cells==='string'&&page.cells.length===32*p.height&&stamp(page.cells)===page.v)
    for(let y=0;y<p.height;y++)check(page.cells.slice(y*32+p.width,y*32+32)===' '.repeat(32-p.width))
  }
  if(area.arena)check(keys(entities).length===2&&!v.gates&&!v.fields&&area.width===15&&area.height===9)
  for(const list of [v.shots,...(area.arena?[]:[v.gates,v.fields])])check(list.every(q=>visible(area,h,q)))
  if(v.signs!==undefined){
    check(!area.arena&&Array.isArray(v.signs)&&v.signs.length<=64)
    for(const p of v.signs)check(visible(area,h,p)&&typeof p.name==='string'&&p.name.length<=80&&
      typeof p.visited==='boolean'&&typeof p.closed==='boolean')
  }
  const q=self.workshop
  check(q&&keys(q).join(',')==='cost,rank,reason'&&valid(q.rank)&&q.rank<=3&&q.cost===3&&valid(self.ore))
  check(q.reason===(area.arena?'duel':q.rank===3?'full':q.reason==='camp'?'camp':self.ore<q.cost?'ore':''))
  check(self.build.slots.length===4)
}
export function apply(state,m,binding){
  check(m.b===binding&&valid(m.r)&&m.r>0)
  if(state&&m.r<=state.rev)return state
  const id=Number(binding.split('/').at(-2))
  check(valid(m.t)&&m.t>=(state?.tick??0)&&valid(m.a)&&m.a>=(state?.ack??0)&&(m.d===null||valid(m.d)&&m.d<=m.t))
  const strict=binding.startsWith('wob-coop-7/'),standard=strict||binding.startsWith('wob-coop-6/')
  let v=m.v
  if(m.base!==null){
    check(state&&state.binding===binding&&state.rev===m.base&&m.r===m.base+1)
    validate(state.view,id,state.tick,standard)
    check(summary(state.view)===state.hash)
    v={...state.view}
    for(const k of keys(m.v)){
      check(Object.hasOwn(v,k)&&k!=='ctx'&&k!=='area')
      if(!dictionaries.includes(k)){v[k]=m.v[k];continue}
      v[k]={...v[k]}
      const seen=new Set()
      for(const [key,old,value] of m.v[k]){
        check(typeof key==='string'&&(k==='pages'?/^\d+,\d+$/:/^[bh]\d+$/).test(key)&&!seen.has(key))
        seen.add(key)
        check(old===(k==='pages'?v[k][key]?.v??null:!!v[k][key]))
        if(value===null){check(v[k][key]);delete v[k][key]}
        else v[k][key]=value
      }
    }
  }
  check(strict===!!v.magic&&strict===!!v.self.soul)
  if(strict){
    const {marks,tells,clock}=v.magic
    check(valid(clock)&&marks.length<=32&&tells.length<=60&&valid(v.self.soul.channel)&&v.self.soul.channel<=100)
    for(const q of [...marks,...tells])check(visible(v.area,v.entities['h'+id],q)&&valid(q.owner))
  }
  validate(v,id,m.t,standard)
  check(summary(v)===m.h&&(!state||v.ctx>state.view.ctx||v.ctx===state.view.ctx&&json(v.area)===json(state.view.area)))
  let cursor=state?.cursor??0
  const effects=[]
  check(Array.isArray(m.f)&&m.f.length<=64)
  for(const e of m.f){
    check(valid(e.i)&&e.ctx===v.ctx&&visible(v.area,v.entities['h'+id],e))
    if(e.i>cursor){effects.push(e);cursor=e.i}
  }
  return {rev:m.r,tick:m.t,durable:m.d,binding,ack:m.a,outcome:m.o,notice:m.n,view:v,hash:m.h,effects,cursor}
}
// No part affects the applied baseline. Use a single, finite assembly.
export function assemble(cache,m,binding,now){
  check(m.b===binding)
  if(!m.part){delete cache.transfer;return m}
  const {part,count,index,data}=m
  check(typeof part==='string'&&part.length<=32&&valid(count)&&count<=6&&valid(index)&&index<count&&
    typeof data==='string'&&data.length<=60000)
  if(!index)cache.transfer={part,count,start:now,items:[]}
  const a=cache.transfer
  check(a?.part===part&&a.count===count&&index===a.items.length&&now-a.start<=5000)
  a.items.push(data)
  if(a.items.length<count)return
  delete cache.transfer
  const bytes=Uint8Array.from(atob(a.items.join('')),c=>c.charCodeAt(0))
  check(bytes.length<=262144)
  const result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
  check(result.base===null&&stamp(json(result))===part)
  return result
}
