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
