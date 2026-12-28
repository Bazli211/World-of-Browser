// Registry data selects a closed set of engine effects. Only owned ranks cost points.
import core from '../content/skills.json' with { type: 'json' }
import { data, label, bounded, ensure, only } from './regions.ts'
import type { Hero, World } from './engine.ts'

export type NodeDef={
  id:string,name:string,kind:'active'|'passive',effect:string,level:number,costs:number[],
  requires:Record<string,number>,path:string,cooldown:number
}
export type Tree={version:number,nodes:NodeDef[]}
export type Build={
  ranks:Record<string,number>,slots:string[],ready:Record<string,number>,block:number,veil:number
}
export const skillVersion=core.version
export const freshBuild=():Build=>({ranks:{},slots:['','','',''],ready:{},block:0,veil:0})
export const nodes=(w:World):NodeDef[]=>[...core.nodes as NodeDef[],...w.addons.flatMap(a=>a.tree?.nodes??[])]
const base=new Map((core.nodes as NodeDef[]).map(n=>[n.id,n]))
export const lookup=(w:World,id:string)=>base.get(id)??w.addons.find(a=>id.startsWith(a.id+':'))?.tree?.nodes.find(n=>n.id===id)
const record=(v:unknown)=>!!v&&typeof v==='object'&&!Array.isArray(v)
const active=['lance','wave','block','storm','veil']
const passive=['edge','haste','hide']
export function validateTree(tree:Tree,owner:string,dependencies:Record<string,number>,index:Map<string,object>,all:Map<string,NodeDef>){
  only(tree,'version nodes')
  ensure(tree.version===skillVersion&&Array.isArray(tree.nodes)&&bounded(tree.nodes.length,1,12),'Unsupported skill tree.')
  for(const n of tree.nodes){
    only(n,'id name kind effect level costs requires path cooldown')
    ensure(typeof n.id==='string'&&n.id.startsWith(owner+':')&&/^[a-z][a-z0-9-]{0,23}$/.test(n.id.slice(owner.length+1))&&!index.has(n.id)&&label(n.name))
    ensure(typeof n.effect==='string'&&(n.kind==='active'?active.includes(n.effect)&&bounded(n.cooldown,24,120):
      n.kind==='passive'&&passive.includes(n.effect)&&n.cooldown===0))
    ensure(bounded(n.level,2,60)&&['','fury','ward'].includes(n.path)&&Array.isArray(n.costs)&&bounded(n.costs.length,1,3)&&n.costs.every(c=>bounded(c,1,5)))
    ensure(record(n.requires)&&Object.keys(n.requires).length<=3)
    index.set(n.id,n);all.set(n.id,n)
  }
  const visiting=new Set<string>(),done=new Map<string,string>()
  function visit(n:NodeDef):string{
    if(done.has(n.id))return done.get(n.id)!
    ensure(!visiting.has(n.id),'Circular skill tree.')
    visiting.add(n.id)
    let path=n.path
    for(const [id,rank] of Object.entries(n.requires)){
      const parent=all.get(id),pack=id.split(':')[0]
      ensure(parent&&bounded(rank,1,parent.costs.length)&&parent.level<=n.level,'Invalid prerequisite.')
      if(n.id.startsWith(owner+':'))ensure(pack===owner||Object.hasOwn(dependencies,pack),'Unpinned prerequisite.')
      const choice=visit(parent)
      ensure(!choice||!path||path===choice,'Incompatible mastery paths.')
      path=path||choice
    }
    visiting.delete(n.id);done.set(n.id,path)
    return path
  }
  for(const n of tree.nodes)visit(n)
}
export function compatible(old:Tree,next:Tree){
  for(const a of old.nodes){
    const b=next?.nodes.find(n=>n.id===a.id)
    ensure(b&&a.kind===b.kind&&a.effect===b.effect&&a.level===b.level&&a.path===b.path&&a.cooldown===b.cooldown&&
      String(a.costs)===String(b.costs)&&Object.keys(a.requires).length===Object.keys(b.requires).length&&
      Object.entries(a.requires).every(([id,rank])=>b.requires[id]===rank),'Skill revision requires a migration.')
  }
}
export function eligible(h:Hero,n:NodeDef){
  if(h.soul)return false // @basin
  return h.level>=n.level&&(!n.path||h.path===n.path)&&
    Object.entries(n.requires).every(([id,rank])=>h.build.ranks[id]>=rank)
}
export function learn(w:World,h:Hero,id:string){
  if(w.progression)return false // @basin
  const n=lookup(w,id),rank=h.build.ranks[id]??0
  if(!n||!eligible(h,n)||rank>=n.costs.length||h.points<n.costs[rank])return false
  h.points-=n.costs[rank]
  h.build.ranks[id]=rank+1
  return true
}
export function put(w:World,h:Hero,slot:number,id:string){
  if(w.progression)return false // @basin
  const s=h.build.slots
  if(!bounded(slot,0,3)||s[slot]===id)return false
  if(id){
    if(!h.build.ranks[id]||lookup(w,id)?.kind!==(slot===3?'passive':'active'))return false
    const old=s.indexOf(id)
    if(old!==-1)s[old]=s[slot]
  }
  s[slot]=id
  return true
}
export function validateBuild(w:World,h:Hero){
  const b=h.build
  only(b,'ranks slots ready block veil')
  ensure(record(b.ranks)&&record(b.ready)&&bounded(b.block,0,w.tick+18)&&bounded(b.veil,0,w.tick+10))
  let spent=h.power+h.guard
  for(const [id,rank] of Object.entries(b.ranks)){
    const n=lookup(w,id)
    ensure(n&&eligible(h,n)&&bounded(rank,1,n.costs.length))
    for(let i=0;i<rank;i++)spent+=n.costs[i]
  }
  ensure(spent+h.points===h.level-1,'Skill points do not balance.')
  ensure(Array.isArray(b.slots)&&b.slots.length===4&&b.slots.every((id,i)=>id===''||
    typeof id==='string'&&b.slots.indexOf(id)===i&&b.ranks[id]&&lookup(w,id)?.kind===(i===3?'passive':'active')))
  for(const [id,end] of Object.entries(b.ready)){
    const n=lookup(w,id)
    ensure(n?.kind==='active'&&b.ranks[id]&&bounded(end,1,w.tick+n.cooldown))
  }
  for(const [effect,end] of [['block',b.block],['veil',b.veil]] as const)
    if(end)ensure(Object.keys(b.ready).some(id=>lookup(w,id)?.effect===effect))
}
export function registerBase(index:Map<string,object>){
  const all=new Map<string,NodeDef>()
  validateTree(core as Tree,data.id,{},index,all)
  return all
}

export function bonus(w:World,h:Hero,effect:string){
  if(w.progression)return 0 // @basin
  const id=h.build.slots[3]
  return id&&lookup(w,id)?.effect===effect?h.build.ranks[id]:0
}
export function incoming(w:World,h:Hero,n:number){
  if(h.build.veil>w.tick)return 0
  return Math.max(1,Math.ceil((n-bonus(w,h,'hide')*2)/(h.build.block>w.tick?2:1)))
}
export const reach=(n:NodeDef)=>n.effect==='lance'?6:n.effect==='storm'?3:2
export const offensive=(n:NodeDef)=>n.effect!=='block'&&n.effect!=='veil'
export function available(w:World,h:Hero,slot:number){
  if(w.progression)return  // @basin
  if(h.mode==='dormant'||!bounded(slot,0,2))return
  const id=h.build.slots[slot]
  if(!id||!h.build.ranks[id]||h.build.ready[id]>w.tick)return
  return lookup(w,id)
}
// Executed only after the host/simulation has found a legal target.
export function cast(w:World,h:Hero,n:NodeDef){
  if(w.progression)return 0 // @basin
  const b=h.build,rank=b.ranks[n.id]
  b.ready[n.id]=w.tick+n.cooldown-3*bonus(w,h,'haste')
  if(n.effect==='block')b.block=w.tick+9+3*rank
  if(n.effect==='veil')b.veil=w.tick+4+2*rank
  return rank
}
// Graphs are acyclic at registration. Resolve a whole branch before spending
// anything, including when the last prerequisite needs the opposite mastery.
function expansionGoal(w:World,h:Hero,firstRank:boolean){
  const memo=new Map<string,NodeDef|null>()
  function next(n:NodeDef):NodeDef|null{
    if(memo.has(n.id))return memo.get(n.id)!
    let step:NodeDef|null=n
    if(h.level<n.level||n.path&&n.path!==h.path)step=null
    else for(const [id,rank] of Object.entries(n.requires)){
      if(h.build.ranks[id]>=rank)continue
      const parent=next(lookup(w,id)!)
      if(!parent){step=null;break}
      if(step===n)step=parent
    }
    memo.set(n.id,step)
    return step
  }
  for(const pack of w.addons)for(const node of pack.tree?.nodes??[]){
    const rank=h.build.ranks[node.id]??0
    if(rank>=(firstRank?1:node.costs.length))continue
    const step=next(node)
    if(step)return step
  }
}
export function trainingGoal(w:World,h:Hero){
  if(w.progression)return  // @basin
  const ward=h.path?h.path==='ward':h.persona==='Warden'
  const primary=ward?'block':'lance',trait=ward?'hide':'edge',cap=ward?'veil':'storm'
  const target=new Map<string,number>()
  function baseRank(order:string[]){
    for(const key of order){
      const id=data.id+':'+key,n=base.get(id)!
      const rank=(target.get(id)??0)+1
      target.set(id,rank)
      if((h.build.ranks[id]??0)<rank&&eligible(h,n))return n
    }
  }
  // Keep the original base priorities. Try new branches before repeated ranks.
  return baseRank([primary,trait,'wave',cap])??expansionGoal(w,h,true)??
    baseRank([primary,cap,trait,primary,'wave','wave'])??expansionGoal(w,h,false)
}
// A policy may choose a slot. It cannot grant a cast or bypass cooldowns.
export function tactic(w:World,h:Hero,distance:number){
  if(w.progression)return  // @basin
  const b=h.build
  const rotate=w.addons.length&&b.slots.some((id,i)=>i<3&&id&&!base.has(id))
  let choice:number|undefined,oldest=Infinity
  for(let i=0;i<3;i++){
    const n=available(w,h,i)
    if(!n||(offensive(n)?distance>reach(n):distance>3||b.block>w.tick||b.veil>w.tick))continue
    if(!rotate)return i
    // Pack abilities in later slots must get a turn even if earlier slots
    // alternate perfectly with the NPC's fixed decision interval.
    const ready=b.ready[n.id]??0
    if(ready<oldest){oldest=ready;choice=i}
  }
  return choice
}
