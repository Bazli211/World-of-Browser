import assert from 'node:assert/strict'
import {engine,input} from './stage.mjs'
const m=await engine()
// Staged solo origin. Branch the clock before the spell, never edit a
// pending action, hero ID, clock or receipt. Both controllers leave the Vale.
export async function hosted(spell,delay=0,opening='pulse'){
  const w=m.start(0,true,2201,128),[vale,basin]=w.regions
  const travel={travel:basin.id}
  while(w.tick<11+delay){
    const go=h=>h.regionId===basin.id?{}:travel
    m.tick(w,go(w.heroes[0]),new Map([[4,go(w.heroes[3])]]))
  }
  assert([0,3].every(i=>w.heroes[i].regionId===basin.id))
  assert(m.switchHero(w,{name:'Ember',race:1,affinity:0},'dormant'))
  const h=w.heroes[5],level=spell==='brand'?4:3
  Object.assign(h,{x:21,y:10,level,points:level-1,move:0,cooldown:0})
  for(const [name,slot] of [...(level===4?[['brand',1]]:[]),['ashwake',0],['banked-ember',3]]){
    assert(m.command(w,h,'learn:wob.runes:'+name))
    assert(m.command(w,h,'slot:'+slot+':wob.runes:'+name))
  }
  for(const b of vale.beasts)if(!b.boss)b.move=vale.clock+10
  Object.assign(vale.beasts[1],{x:spell==='brand'?26:25,y:10,move:vale.clock+6})
  assert(['adjacent','pulse'].includes(opening))
  Object.assign(vale.beasts[6],opening==='pulse'?{x:21,y:12,move:vale.clock+5,hp:12}:{x:21,y:11,hp:12})
  const u=await m.decode(await m.encode(w))
  const seat=new Map([[4,{}]])
  m.tick(u,input(spell),seat)
  m.tick(u,{},seat)
  m.tick(u,{},seat)
  assert(m.switchHero(u,{id:1},'auto'))
  return m.decode(await m.encode(u))
}
