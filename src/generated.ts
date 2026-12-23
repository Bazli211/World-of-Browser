// Test entry point only. Loading owns a detached candidate until commit.
// The caller pauses the world while loading and presents status between slices.
import {prepareGround} from './ground.ts'
import {populate} from './engine.ts'
import {bossesIn} from './extensions.ts'
import {ensure,gates,reader,spec,ground} from './regions.ts'
import type {Region,World} from './engine.ts'
import type {XY} from './regions.ts'

export function stageRegion(w:World,old:Region,terrain:{
  seed:number,version:number,revision:number,width:number,height:number,
  entry:XY,sites:XY[],objective?:XY,page:(x:number,y:number)=>Uint8Array|undefined,
  read:(x:number,y:number)=>string|undefined
},initial=false){
  const i=w.regions.indexOf(old),at=w.tick
  ensure(i>=0)
  const {seed,version,revision,width,height,entry,sites,page,read}=terrain
  const r={...old,width,height,seed,terrain:[],beasts:initial?[]:old.beasts}
  const residents=w.heroes.filter(h=>h.regionId===r.id)
  const required=[...sites,...spec(r).camps,...gates(w.regions,r.id),...bossesIn(w,r),
    ...residents,...r.beasts.filter(b=>!b.spawn)]
  const index=prepareGround({id:r.id,width,height,version,seed},revision,entry,required,page,read)
  if(terrain.objective)Object.assign(index,{objective:{...terrain.objective}})
  r[reader]=Object.assign((x:number,y:number)=>read(x,y),{ground:index})
  let failed=false
  return {
    get status(){
      const {completed,total,failed:invalid}=index.progress
      return failed||invalid?'Generation failed':index.ready?'Ready':'Checking walking routes '+completed+'/'+total
    },
    slice:index.slice,
    commit(){
      ensure(!failed&&index.ready&&w.tick===at&&w.regions[i]===old,'Connectivity unavailable or stale')
      try{
        if(initial)populate(w,r)
      }catch(error){failed=true;throw error}
      // Gate chains can cross this region even when both endpoints are elsewhere.
      for(const h of w.heroes){h.journey='';h.exploration.target=''}
      w.regions[i]=r
      ground(old)?.invalidate?.()
      return r
    }
  }
}
