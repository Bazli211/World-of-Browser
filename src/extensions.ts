// API 2 adds definitions to a world without requiring another map or executable scripts.
import { data, ensure, landing, dist, gates, live, neighbours, key, catalogue, species, spec, label, namespace, bounded, only } from './regions.ts'
import { newRealm } from './civ.ts'
import { registerBase, validateTree, compatible } from './skills.ts'
import type { Tree } from './skills.ts'
import type { XY } from './regions.ts'
import type { World, Hero, Region, Beast } from './engine.ts'

type Named={id:string,name:string}
type Skill=Named & {level:number,kind:'strike'|'burst'|'mend',power:number}
type Element=Named & {reaction:string,skill:string,effect:string,color:string}
type Faction=Named & {title:string}
type Boss=Named & XY & {region:string,hp:number,xp:number,damage:number,speed:number,glyph:string,sprite:number,rage:number}
type Pet=Named & {palette:string[],frames:string[][]}
export type Addon=Named & {
  api:2|3,tree?:Tree,version:number,requires:Record<string,number>,author:string,license:string,
  skills:Skill[],elements:Element[],factions:Faction[],bosses:Boss[],companions:Pet[]
}
const categories=['skills','elements','factions','bosses','companions'] as const
const color=(s:string)=>typeof s==='string'&&/^#[0-9a-fA-F]{6}$/.test(s)
const indexed=(s:string)=>typeof s==='string'&&/^[a-z][a-z0-9-]{0,23}$/.test(s)
export const factionsIn=(w:World):Faction[]=>[...data.factions,...w.addons.flatMap(a=>a.factions)]
export const elementsIn=(w:World):Element[]=>[...data.elements,...w.addons.flatMap(a=>a.elements)]
import { soul } from './runes.ts' // @basin
export const affinityOf=(w:World,h:Hero)=>w.progression?soul(h):data.elements[h.affinity]??elementsIn(w)[h.affinity] // @basin
/* // @basin
export const affinityOf=(w:World,h:Hero):Element=>data.elements[h.affinity]??elementsIn(w)[h.affinity]
*/ // @basin
export const equipped=(w:World,h:Hero)=>h.skill?w.addons.flatMap(a=>a.skills).find(s=>s.id===h.skill):undefined
export const bossesIn=(w:World,r:Region)=>w.addons.flatMap(a=>a.bosses).filter(b=>b.region===r.id)
export const bossOf=(w:World,b:Beast)=>w.addons.flatMap(a=>a.bosses).find(d=>d.id===b.boss)!
export const creature=(w:World,r:Region,b:Beast)=>b.boss?bossOf(w,b):species(r,b.kind)
export const pinned=(w:World)=>[...w.regions.map(r=>r.pack??data),...w.addons].map(p=>p.id+'@'+p.version)
export function definitions(w:World){
  ensure(Array.isArray(w.addons)&&w.addons.length<=6)
  const index=catalogue(w.regions)
  const names=new Set([...index.definitions.values()].map((v:any)=>v.name))
  const all=registerBase(index.definitions)
  const sites=new Set<string>()
  for(const a of w.addons){
    only(a,'id name api version requires author license skills elements factions bosses companions'+(a.api===3?' tree':''))
    ensure((a.api===2||a.api===3)&&namespace(a.id)&&!index.versions.has(a.id)&&bounded(a.version,1,9999))
    ensure(label(a.name)&&label(a.author)&&label(a.license))
    ensure(a.requires&&typeof a.requires==='object'&&!Array.isArray(a.requires)&&a.requires[data.id]===data.version)
    for(const [id,value] of Object.entries(a.requires))ensure(index.versions.has(id)&&index.versions.get(id)===value,'Missing pack dependency.')
    index.versions.set(a.id,a.version)
    let size=0
    for(const category of categories){
      const items=a[category]
      ensure(Array.isArray(items)&&items.length<=4)
      size+=items.length
      for(const item of items){
        ensure(label(item.name)&&!names.has(item.name)&&typeof item.id==='string'&&item.id.startsWith(a.id+':')&&indexed(item.id.slice(a.id.length+1)))
        ensure(!index.definitions.has(item.id),'Duplicate definition.')
        index.definitions.set(item.id,item)
        names.add(item.name)
      }
    }
    if(a.api===3){
      validateTree(a.tree!,a.id,a.requires,index.definitions,all)
      size+=a.tree!.nodes.length
    }
    ensure(size>0&&JSON.stringify(a).length<=32000)
    for(const s of a.skills){
      only(s,'id name level kind power')
      ensure(['strike','burst','mend'].includes(s.kind)&&bounded(s.power,1,6)&&bounded(s.level,1,20))
    }
    for(const e of a.elements){
      only(e,'id name reaction skill effect color')
      ensure(color(e.color)&&label(e.skill)&&typeof e.effect==='string'&&/^[a-zA-Z0-9 .,'-]{1,96}$/.test(e.effect))
      ensure(['drain','burn','chill','root','push'].includes(e.reaction))
    }
    for(const f of a.factions){
      only(f,'id name title');ensure(label(f.title))
    }
    for(const b of a.bosses){
      only(b,'id name region x y hp damage speed xp glyph sprite rage')
      const r=w.regions.find(r=>r.id===b.region)
      ensure(r&&Object.hasOwn(a.requires,r.pack?.id??data.id)&&landing(r,b))
      ensure(spec(r).camps.every(c=>dist(c,b)>=3)&&!gates(w.regions,r.id).some(g=>dist(g,b)<=1))
      const key=r.id+'@'+b.x+','+b.y
      ensure(!sites.has(key),'Two bosses share a lair.');sites.add(key)
      ensure(bounded(b.hp,50,1000)&&bounded(b.damage,1,40)&&bounded(b.speed,2,30)&&bounded(b.xp,1,40))
      ensure(bounded(b.rage,1,20)&&typeof b.glyph==='string'&&/^[A-Z]$/.test(b.glyph)&&bounded(b.sprite,0,2))
    }
    for(const p of a.companions){
      only(p,'id name palette frames')
      ensure(Array.isArray(p.palette)&&bounded(p.palette.length,1,8)&&p.palette.every(color))
      ensure(Array.isArray(p.frames)&&bounded(p.frames.length,1,4))
      for(const frame of p.frames){
        ensure(Array.isArray(frame)&&frame.length===9)
        ensure(frame.every(row=>typeof row==='string'&&/^[.0-7]{9}$/.test(row)&&[...row].every(x=>x==='.'||+x<p.palette.length)))
        ensure(frame.some(row=>/[0-7]/.test(row)))
      }
    }
  }
  return index
}
export function newBoss(boss:Boss,id:number,clock:number):Beast{
  return {id,boss:boss.id,kind:0,hp:boss.hp,x:boss.x,y:boss.y,move:clock+15,
    strike:0,spawn:0,rooted:0,chilled:0,burned:0,source:0}
}
// A lair is a passage until its owner arrives. Resolve that instant in slot
// order. Only occupied or protected cells need expanding, never the whole grid.
export function clearLair(w:World,r:Region,lair:XY){
  const visitors=live(r,lair)
  if(!visitors.length)return true
  const avoid=new Set([...live(r),...bossesIn(w,r),...gates(w.regions,r.id),
    ...w.heroes.filter(h=>h.regionId===r.id&&h.mode!=='dormant'),
    ...r.bolts.flatMap(b=>b.path)].map(p=>key(r,p)))
  const seen=new Set([key(r,lair)]),queue=[lair],places:XY[]=[]
  for(const from of queue){
    for(const p of neighbours(r,from)){
      const id=key(r,p)
      if(seen.has(id))continue
      seen.add(id)
      queue.push(p)
      if(avoid.has(id)||spec(r).camps.some(c=>dist(c,p)<=1))continue
      places.push(p)
      if(places.length===visitors.length){
        visitors.forEach((b,i)=>Object.assign(b,places[i]))
        return true
      }
    }
  }
  return false
}
export function registerAddon(w:World,p:Addon){
  const i=w.addons.findIndex(a=>a.id===p.id)
  const previous=w.addons[i]
  if(i===-1)w.addons.push(structuredClone(p))
  else{
    const old=w.addons[i]
    ensure(p.version>old.version,'Increase the pack version.')
    w.addons[i]=structuredClone(p)
  }
  // Work only on a staged copy. Appended IDs keep existing numeric slots stable.
  definitions(w)
  if(i!==-1){
    if(previous.tree)compatible(previous.tree,p.tree!)
    // Changes to definition order need a separate migration.
    for(const group of categories){
      ensure(previous[group].length===p[group].length&&previous[group].every((v,j)=>v.id===p[group][j].id),'Keep definition IDs and order.')
    }
    for(const [j,b] of previous.bosses.entries()){
      const next=p.bosses[j]
      ensure(next.region===b.region&&next.x===b.x&&next.y===b.y,'Boss relocation requires a migration.')
    }
  }else{
    for(let j=0;j<p.factions.length;j++){
      w.crowns.push(0)
      w.civ.realms.push(newRealm())
      for(const s of w.civ.sites){s.service.push(0);s.pressure.push(0)}
      for(const r of w.regions)r.influence.push(0)
    }
    for(const boss of p.bosses){
      const r=w.regions.find(r=>r.id===boss.region)!
      ensure(!r.bolts.some(b=>b.path.some(p=>!dist(p,boss))),'Wait for the shot to pass the lair.')
      ensure(clearLair(w,r,boss),'No room beside the boss lair.')
      r.beasts.push(newBoss(boss,r.beasts.length,r.clock))
    }
  }
  w.content=pinned(w)
}
