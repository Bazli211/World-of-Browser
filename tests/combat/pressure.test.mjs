import assert from 'node:assert/strict'
import test from 'node:test'
import {start} from '../runes/world.mjs'
import {command} from '../../src/engine.ts'
import {challenge} from '../../src/arena.ts'
import {options,choice} from '../../src/runes.ts'
import {consider} from '../../src/runebot.ts'

for(const origin of [0,1]){
 test('Combat pressure uses the acting body · origin '+origin,()=>{
  const w=start(origin,true),[h,other]=[w.heroes[0],w.heroes[3]]
  Object.assign(h,{level:3,points:2})
  const control=options(h)[3]
  assert(command(w,h,'learn:'+control.id))
  assert(command(w,h,'slot:0:'+control.id))
  const d=challenge(h,other)
  d.residue=[]
  const [body,enemy]=d.fighters
  Object.assign(enemy,{x:body.x+2,y:body.y})
  const choose=(z,p)=>choice(h,consider(w,z,h,p,{}),w.tick).id
  const hp=[45,54,55,90]
  for(const persona of ['Explorer','Hunter','Warden']){
   h.persona=persona
   for(const inside of hp){
    body.hp=inside
    const actions=[]
    for(const outside of hp){
      h.hp=outside
      const decision=choose(d,body)
      actions.push(decision)
      assert.equal(decision===control.id,persona==='Warden'||inside<55,JSON.stringify({origin,persona,inside,outside}))
    }
    assert.equal(new Set(actions).size,1)
   }
   const field={width:9,height:1,terrain:['.........'],beasts:[{id:9,hp:120,x:4,y:0}],residue:[]}
   Object.assign(h,{x:2,y:0})
   for(const health of hp){
    h.hp=health
    assert.equal(choose(field,h)===control.id,persona==='Warden'||health<55)
   }
   field.beasts.push({id:10,hp:120,x:3,y:0})
   assert.equal(choose(field,h),control.id)
  }
 })
}
