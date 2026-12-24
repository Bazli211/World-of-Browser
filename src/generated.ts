// Test entry point only. Loading owns a detached candidate until commit.
// The caller pauses the world while loading and presents status between slices.
import {navigate,cancelTrip} from './expeditions.ts'
import {routes} from './routes.ts'
import {prepareGround} from './ground.ts'
import {populate} from './engine.ts'
import {bossesIn,newBoss} from './extensions.ts'
import {checkFields} from './fields.ts'
import {bounded,clear,ensure,gates,ground,inside,key,landing,occupant,open,reader,spec} from './regions.ts'
import type {Region,World} from './engine.ts'
import type {XY} from './regions.ts'

function checkRoster(r:Region,defs:ReturnType<typeof bossesIn>){
  const n=spec(r).capacity
  ensure(r.beasts.length===n+defs.length,'Incomplete creature roster')
  for(const [i,b] of r.beasts.entries()){
    ensure(b&&b.id===i,'Invalid creature slot')
    if(i<n)ensure(!Object.hasOwn(b,'boss'),'Boss in ordinary slot')
    else{
      const boss=defs[i-n]
      ensure(b.boss===boss.id&&b.kind===0,'Changed boss order')
      ensure(bounded(b.hp,0,boss.hp)&&Number.isSafeInteger(b.spawn)&&b.spawn>=0&&
        (b.hp===0)===(b.spawn>0),'Invalid boss state')
    }
  }
}

function checkActions(w:World,old:Region,r:Region){
  const owner=(id:number)=>bounded(id,1,w.heroes.length)&&w.heroes[id-1].mode!=='dormant'
  for(const b of r.beasts){
    ensure(b.source===0||owner(b.source),'Invalid burn source')
    if(b.assist)ensure(!b.spawn&&owner(b.assist.id)&&bounded(b.assist.until,0,r.clock+50),'Invalid hunt assist')
  }
  checkFields(w,r)
  for(const p of r.patches)ensure(open(r,p)&&owner(p.owner),'Invalid burning patch')
  for(const b of r.bolts){
    // Reusing a numeric slot for a new creature must never retarget a paid shot.
    ensure(bounded(b.target,0,r.beasts.length-1)&&r.beasts[b.target]===old.beasts[b.target],
      'Rebuild would change a pending target')
    ensure(owner(b.owner)&&inside(r,b.origin)&&bounded(b.path.length,1,6)&&
      b.path.every(p=>inside(r,p)&&clear(r,p)),'Invalid pending shot')
    if(old.beasts!==r.beasts)for(const p of b.path){
      const hit=occupant(old,p)
      ensure(!hit||r.beasts[hit.id]===hit,'Rebuild would remove an interceptor')
    }
  }
}

export function stageRegion(w:World,old:Region,terrain:{
  routing?:boolean,id?:string,seed:number,version:number,revision:number,width:number,height:number,
  entry:XY,sites:readonly (XY & {id?:string,kind?:string,name?:string})[],objective?:XY,page:(x:number,y:number)=>Uint8Array|undefined,
  read:(x:number,y:number)=>string|undefined
},initial=false,mode:'replace'|'restore'='replace'){
  ensure(mode!=='restore'||!initial,'Cannot repopulate a checkpoint')
  const i=w.regions.indexOf(old),at=w.tick
  ensure(i>=0&&(terrain.id===undefined||terrain.id===old.id),'Wrong terrain region')
  const {seed,version,revision,width,height,entry,sites,page,read}=terrain
  const r:Region={...old,width,height,seed,terrain:[],beasts:initial?[]:old.beasts}
  const defs=bossesIn(w,r),capacity=spec(r).capacity
  const fresh=initial&&old.beasts.length===0
  // Only an empty population is new. Never recreate a missing or wounded boss
  // in a populated region. Survivors are read-only until the single publication.
  if(!fresh)checkRoster(old,defs)
  const bosses=fresh?defs.map((d,k)=>newBoss(d,capacity+k,r.clock)):old.beasts.slice(capacity)
  const residents=w.heroes.filter(h=>h.regionId===r.id)
  const required=[...sites,...spec(r).camps,...gates(w.regions,r.id),...defs,
    ...residents,...(initial?bosses:r.beasts).filter(b=>!b.spawn)]
  const reserved=new Set<number>()
  const router=(terrain.routing??version===2)?routes(width,height,page):undefined
  const index=Object.assign(prepareGround({id:r.id,width,height,version,seed},revision,entry,required,page,read,'sparse',undefined,router?.observe),{reserved,router,cancelTrip,navigate:router?navigate:undefined})
  if(router){
    const same=index.same
    index.same=(to,from)=>same(to,from)&&(!router.restricted||router.connected(from??entry,to))
    const crossings=sites.filter(s=>s.id&&(s.kind==='bridge'||s.kind==='pass'))
    Object.assign(index,{staticSame:same,crossings,sites:sites.filter(s=>s.id&&s.name&&s.kind).map(s=>
      ({x:s.x,y:s.y,id:s.id,name:s.name,kind:s.kind}))})
  }
  if(terrain.objective)Object.assign(index,{objective:{...terrain.objective}})
  r[reader]=Object.assign((x:number,y:number)=>{
    const tile=read(x,y)
    return tile&&router?.blocked(x,y)?'#':tile
  },{ground:index})
  let failed=false
  return {
    get status(){
      const {completed,total,failed:invalid}=index.progress
      return failed||invalid?'Generation failed':index.ready?'Ready':'Checking walking routes '+completed+'/'+total
    },
    slice:index.slice,
    commit(){
      ensure(!failed&&index.ready&&w.tick===at&&w.regions[i]===old&&r.roadblocks===old.roadblocks,'Connectivity unavailable or stale')
      try{
        const current=bossesIn(w,r)
        ensure(current.length===defs.length&&current.every((d,k)=>d===defs[k]),'Stale boss definitions')
        if(initial){
          for(const b of bosses)if(!b.spawn)reserved.add(key(r,b))
          for(const d of defs)reserved.add(key(r,d))
          // Do not roll a new interceptor into an in-flight boss shot.
          for(const bolt of r.bolts)for(const p of bolt.path)reserved.add(key(r,p))
          populate(w,r)
          r.beasts.push(...bosses)
          reserved.clear()
        }
        for(const d of defs){
          ensure(landing(r,d),'Invalid boss lair')
          reserved.add(key(r,d))
        }
        checkRoster(r,defs)
        for(const b of r.beasts)ensure(b.spawn?open(r,b):landing(r,b),'Invalid creature location')
        checkActions(w,old,r)
        if(r.roadblocks?.length)applyCrossings(w,r,r.roadblocks)
      }catch(error){failed=true;throw error}
      // Gate chains can cross this region even when both endpoints are elsewhere.
      if(mode!=='restore')for(const h of w.heroes){h.journey='';h.exploration.target=''}
      w.regions[i]=r
      ground(old)?.invalidate?.()
      return r
    }
  }
}

// A temporary crossing closure affects movement after staging. The immutable
// plan and its required-site validation remain unchanged. Apply between ticks.
export function closeCrossings(w:World,r:Region,ids:string[]){
  ensure(w.regions.includes(r))
  applyCrossings(w,r,ids)
}
function applyCrossings(w:World,r:Region,ids:string[]){
  const index=ground(r)
  ensure(index?.ready&&index.router&&index.crossings)
  ensure(ids.length<=6&&new Set(ids).size===ids.length)
  const points=ids.flatMap(id=>{
    const s=index.crossings!.find(s=>s.id===id)
    ensure(s,'Unknown crossing')
    return [-1,0,1].map(d=>({x:s.x+d,y:s.y}))
  })
  const protectedTiles=[...w.heroes.filter(h=>h.regionId===r.id),...r.beasts.filter(b=>!b.spawn),
    ...r.bolts.flatMap(b=>b.path),...bossesIn(w,r),...gates(w.regions,r.id),...spec(r).camps]
  for(const p of points)ensure(inside(r,p)&&!protectedTiles.some(q=>q.x===p.x&&q.y===p.y),'Occupied crossing')
  index.router.restrict(points)
  // Only the closure IDs are authoritative. Never snapshot a cache epoch.
  if(ids.length)r.roadblocks=[...ids].sort()
  else delete r.roadblocks
}
