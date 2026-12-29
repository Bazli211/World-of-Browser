// Synthetic local-clock collision. No fixtures or hooks in shipped builds.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
export const hash=s=>createHash('sha256').update(s).digest('hex')
export async function engine(dir='.'){
  const modules=['tests/runes/world.mjs','src/engine.ts','src/runes.ts','src/persistence/codec.ts','src/persistence/vault.ts','src/persistence/database.ts']
  return Object.assign({},...await Promise.all(modules.map(f=>import(pathToFileURL(resolve(dir,f))))))
}
export const spells=['kindle','brand']
export function setup(m,spell,opening='adjacent'){
  const w=m.start(1,false,2201,128),[vale,basin]=w.regions
  assert(m.switchHero(w,{id:4},'auto'))
  for(let i=0;i<100&&w.heroes[3].regionId!==basin.id;i++)m.tick(w,{travel:basin.id})
  assert.equal(w.heroes[3].regionId,basin.id)
  assert(m.switchHero(w,{id:1},'dormant'))
  while(w.tick%3!==2)m.tick(w)
  const h=w.heroes[0],brand=spell==='brand',level=brand?4:3
  Object.assign(h,{x:21,y:10,level,points:level-1,move:0,cooldown:0})
  for(const [name,slot] of [...(brand?[['brand',1]]:[]),['ashwake',0],['banked-ember',3]]){
    assert(m.command(w,h,'learn:wob.runes:'+name))
    assert(m.command(w,h,'slot:'+slot+':wob.runes:'+name))
  }
  for(const b of vale.beasts)if(!b.boss)b.move=vale.clock+10
  Object.assign(vale.beasts[1],{x:brand?26:25,y:10,move:vale.clock+6})
  // Keep the historical fight. In the pulse opening the creature moves
  // into reach after the first otherwise idle defensive opportunity.
  assert(['adjacent','pulse'].includes(opening))
  Object.assign(vale.beasts[6],opening==='pulse'?{x:21,y:12,move:vale.clock+5}:{x:21,y:11})
  return w
}
export function input(spell){
  const aim={dir:1}
  return spell==='brand'?{slot:1,expected:'wob.runes:brand',aim}:{burst:true,aim}
}
export function advance(m,w,until,spell='kindle'){
  while(w.tick<until){
    m.tick(w,w.tick===11?input(spell):{})
    if(w.tick===14)assert(m.switchHero(w,{id:4},'auto'))
  }
  return w
}
export async function fixture(m,spell='kindle',until=23,opening='pulse'){
  const w=await m.decode(await m.encode(setup(m,spell,opening)))
  return advance(m,w,until,spell)
}
