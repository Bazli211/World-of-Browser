// Closed v1 book. A world opts in before its first tick. No pack code runs here.
import {ensure,only,bounded,label} from './regions.ts'
export const prefix='wob.runes:'
export const policy=Object.freeze({id:prefix+'strict',revision:1,era:prefix+'alternate',catalogue:prefix+'pair-1'})
export const origins=[
 {id:prefix+'breathcaller',family:prefix+'drakenheart',race:0,name:'Breathcaller',glyph:'≋',color:'#8ff0dc'},
 {id:prefix+'emberheart',family:prefix+'cindervile',race:1,name:'Emberheart',glyph:'◆',color:'#ffb076'}
]
export const source=(race:number)=>race===0?'Mana':'Blight'
export function compileBook(entries:any[]){
  const index=new Map()
  for(const item of entries){
    only(item,'id family race name glyph color')
    ensure([item.id,item.family].every(x=>typeof x==='string'&&/^wob\.runes:[a-z][a-z0-9-]{0,30}$/.test(x)))
    ensure(!index.has(item.id)&&bounded(item.race,0,1)&&label(item.name)&&/^#[a-f0-9]{6}$/.test(item.color)&&typeof item.glyph==='string'&&[...item.glyph].length===1)
    index.set(item.id,Object.freeze({...item}))
  }
  return (id:string,race:number)=>index.get(id)?.race===race?index.get(id):undefined
}
export const identity=compileBook(origins)
export function soul(h){
  const found=identity(h.soul?.id,h.race)
  ensure(found,'Invalid Soul Rune')
  return found
}
export function bindSoul(h){
  ensure(!h.soul&&bounded(h.race,0,1))
  h.affinity=0
  h.skill=''
  h.soul={id:origins[h.race].id,channel:100,regen:0,form:0,ground:0,shared:0,seq:0,pending:null}
}
export function awaken(w){
  ensure(!w.progression&&!w.tick&&w.heroes.every(h=>!h.soul&&h.level===1&&!Object.keys(h.build.ranks).length))
  w.progression={...policy}
  for(const h of w.heroes)bindSoul(h)
  for(const r of w.regions)r.residue=[]
}
export function denyLegacy(w,h,cmd){
  if(!w.progression)return false
  soul(h)
  return /^(attune-|equip-|learn:|slot:)/.test(cmd)
}

// Graph and numeric constants are included in the save and handshake digest.
function node(race,name,op,level,cost,cooldown,range,base,desc,parent=''){
  return {id:prefix+name.toLowerCase().replaceAll(' ','-'),name,op,owner:origins[race].id,level,
    cost,cooldown,range,base,desc,parent:parent?prefix+parent:'',
    kind:cost?'active':'passive',group:cooldown===36?'ground':'form'}
}
export const book=[
 node(0,'Exhale','fan',1,20,24,3,20,'Fan · share damage across two. Step sideways.'),
 node(0,'Focus','ray',2,20,24,4,24,'Narrow breath · dodge the line.','exhale'),
 node(0,'Turn','bend',3,25,30,4,22,'Guide one corner. Move past its pivot.','focus'),
 node(0,'Rime','ice',2,25,36,3,12,'Frost slows twice per strip. Sidestep it.','exhale'),
 node(0,'Measured Breath','refund',3,0,0,0,0,'Recover 3 Mana once per damaging cast.','exhale'),
 node(1,'Kindle','ember',1,20,24,3,16,'Ash pulses for 4 after four steps. Leave the tile.'),
 node(1,'Brand','ember',2,20,24,4,20,'Long ash ray. Leave before the pulse.','kindle'),
 node(1,'Reignite','detonate',3,25,30,4,22,'Spend one own ash. Avoid its cross.','brand'),
 node(1,'Ashwake','ash',2,25,36,3,12,'Seed an ash strip. Avoid standing beside it.','kindle'),
 node(1,'Banked Ember','refund',3,0,0,0,0,'Recover 3 Blight on damage, even a late pulse.','kindle')
]
export function compileTree(rows,definitions=origins){
  compileBook(definitions)
  const all=new Map()
  for(const n of rows){
    only(n,'id name op owner level cost cooldown range base desc parent kind group')
    ensure(/^wob\.runes:[a-z][a-z0-9-]{0,30}$/.test(n.id)&&label(n.name)&&typeof n.desc==='string'&&n.desc.length<120)
    ensure(!all.has(n.id)&&!definitions.some(d=>d.id===n.id||d.family===n.id)&&definitions.some(d=>d.id===n.owner))
    ensure(['fan','ray','bend','ice','ember','detonate','ash','refund'].includes(n.op)&&bounded(n.level,1,12))
    ensure(n.kind===(n.op==='refund'?'passive':'active')&&n.group===(['ice','ash'].includes(n.op)?'ground':'form'))
    ensure(n.kind==='passive'?n.cost===0&&n.cooldown===0&&n.range===0&&n.base===0:
      bounded(n.cost,1,100)&&bounded(n.cooldown,8,36)&&bounded(n.range,1,4)&&bounded(n.base,1,30))
    ensure(typeof n.parent==='string'&&(n.parent?n.level>1:n.level===1&&n.kind==='active'))
    all.set(n.id,Object.freeze({...n}))
  }
  for(const d of definitions)ensure(rows.filter(n=>n.owner===d.id&&!n.parent).length===1)
  for(const root of rows){
    const seen=new Set()
    for(let n=root;n.parent;){
      const p=all.get(n.parent)
      ensure(!seen.has(n.id)&&p?.owner===n.owner&&p.kind==='active'&&p.level<=n.level)
      seen.add(n.id);n=p
    }
  }
  return (h,id)=>{const n=all.get(id);if(n&&n.owner===h.soul?.id&&definitions.some(d=>d.race===h.race&&d.id===n.owner))return n}
}
export const rune=compileTree(book)
for(const list of [book,origins]){for(const x of list)Object.freeze(x);Object.freeze(list)}
export const options=h=>book.filter(n=>n.owner===soul(h).id)
export const signature=h=>options(h).find(n=>!n.parent)
export function trained(h,id){
  const n=rune(h,id)
  return !!n&&h.level>=n.level&&(!n.parent||h.build.ranks[id]===1&&trained(h,n.parent))
}
export function canStudy(h,n){
  return !!(n?.parent&&rune(h,n.id)&&h.points>0&&h.level>=n.level&&!h.build.ranks[n.id]&&trained(h,n.parent))
}
export function study(h,cmd){
  if(cmd.startsWith('learn:')){
    const n=rune(h,cmd.slice(6))
    if(!canStudy(h,n))return false
    h.points--;h.build.ranks[n.id]=1
    return true
  }
  if(!/^slot:[0-3]:/.test(cmd))return false
  const i=+cmd[5],id=cmd.slice(7),slots=h.build.slots,n=rune(h,id)
  if(slots[i]===id||id&&(!n?.parent||!trained(h,id)||(i===3)!==(n.kind==='passive')))return false
  if(id&&slots.includes(id))slots[slots.indexOf(id)]=slots[i]
  slots[i]=id
  return true
}
export function replenish(h,t){
  const s=h.soul
  if(h.mode==='dormant'){
    for(const k of ['form','ground','shared','regen'])if(s[k]>=t)s[k]++
  }else if(s.regen&&t>=s.regen){
    s.channel=Math.min(100,s.channel+2)
    s.regen=s.channel===100?0:t+5
  }
}
export function choice(h,a,t){
  const s=h.soul
  if(!s||s.pending||s.shared>t||h.mode==='dormant'||h.hp<=0)return
  let id
  if(a.slot!==undefined){
    if(!bounded(a.slot,0,2)||!a.expected||h.build.slots[a.slot]!==a.expected)return
    id=a.expected
  }else if(a.burst)id=signature(h).id
  else return
  const n=rune(h,id)
  if(n?.kind==='active'&&trained(h,id)&&s.channel>=n.cost&&s[n.group]<=t)return n
}
export function debit(h,n,t){
  const s=h.soul
  s.channel-=n.cost;s.regen=t+10;s.shared=t+8;s[n.group]=t+n.cooldown
  return ++s.seq
}
export function gain(h){
  const s=h.soul
  s.channel=Math.min(100,s.channel+3)
  if(s.channel===100)s.regen=0
}
