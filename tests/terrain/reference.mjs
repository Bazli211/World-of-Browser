import {legacy as asOld,historical} from '../forge/compare.mjs'
// Run the released modules in their own module graph. Never derive expected values from the candidate.
import assert from 'node:assert/strict'
import {isDeepStrictEqual} from 'node:util'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import * as current from '../../src/engine.ts'
import {decode} from '../../src/storage.ts'
import fen from '../../content/packs/reedwater.json' with {type:'json'}

const dir=resolve(process.env.WOB_RC2||'.rc2')
export const reference=name=>import(pathToFileURL(resolve(dir,'src',name+'.ts')))
export const old=await reference('engine'), storage=await reference('storage')
assert.notEqual(old,current,'WOB_RC2 must be an independent copy of f77cda2')
export const fresh=(engine=old)=>{
  const w=engine.createWorld(42,'Arden',0,0)
  engine.install(w,fen)
  return w
}
export function entered(){
  const w=fresh()
  for(let i=0;i<12;i++)old.tick(w,{travel:fen.region.id})
  return w
}
function difference(a,b,path){
  if(a&&b&&typeof a==='object'&&typeof b==='object'){
    for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
      if(Object.hasOwn(a,k)!==Object.hasOwn(b,k))return path+'.'+k
      if(!isDeepStrictEqual(a[k],b[k]))return difference(a[k],b[k],path+'.'+k)
    }
  }
  return path
}
// Keep the oracle uninterrupted. Reload only the candidate and cross-read its save in RC2.
export function compare(w,other=decode(JSON.stringify(w)),attach=()=>{}){
  assert.deepEqual(asOld(other),w)
  attach(other)
  return {
    get world(){return other},
    reload(){
      const raw=JSON.stringify(other)
      assert.throws(()=>storage.decode(raw))
      assert.deepEqual(storage.decode(JSON.stringify(asOld(other))),w)
      other=decode(raw)
      assert.deepEqual(asOld(other),w)
      attach(other)
    },
    step(input={},guests=new Map()){
      const commands=structuredClone([input,[...guests]])
      const region=old.player(w).regionId
      const expected=old.tick(w,structuredClone(input),structuredClone(guests))
      const actual=current.tick(other,input,guests)
      for(const [name,a,b] of [['effects',expected,actual],['world',w,asOld(other)]]){
        if(!isDeepStrictEqual(a,b))assert.fail('seed '+w.seed+' tick '+w.tick+' region '+region+
          ' commands '+JSON.stringify(commands)+' first difference '+difference(a,b,name))
      }
      return actual
    }
  }
}
export function shot(x,y,tx,ty){
  const w=entered(),r=old.region(w)
  Object.assign(old.player(w),{x,y})
  Object.assign(r.beasts[0],{x:tx,y:ty,hp:1})
  for(const b of r.beasts)b.move=b.strike=r.clock+12
  return w
}
