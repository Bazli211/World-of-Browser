// Validate a detached, fully staged world, before temporary crossings close.
// Missing fields are corrupt in this schema. No Classic defaulting or migration.
import { dist, bounded, ensure, fixedLanding, gates, ground, MAX_REGIONS, only, reader, spec, validatePack, validateTerrain, VALE } from '../regions.ts'
import type { RegionMap } from '../regions.ts'
import type { World } from '../engine.ts'
import { validateWorld } from './invariants.ts'

export function validateGenerated(w:World):void{
  only(w,'v civ skillVersion worldId pack seed tick regions addons content pactUntil duels heroes crowns news')
  ensure(w.v===4&&w.civ.v===3&&Array.isArray(w.duels)&&Array.isArray(w.addons))
  ensure(Array.isArray(w.regions)&&bounded(w.regions.length,2,MAX_REGIONS)&&w.regions.some(r=>ground(r)))
  ensure(Array.isArray(w.heroes)&&w.heroes.length<=12)
  for(const h of w.heroes){
    const optional=(Object.hasOwn(h,'notes')?' notes':'')+(Object.hasOwn(h,'trip')?' trip':'')
    only(h,'id name race homeCamp faction affinity owned mode x y level xp kills points power guard hp move cooldown burst trial wins falls face skill regionId exploration persona journey nextTrip visits mastery path ore gold potions reinforcement renown contract memories build life'+optional)
    ensure(h.life&&h.exploration&&h.build)
  }
  // Validate the authored pack chain against its small embedded layouts.
  // Actual coordinates are checked separately on the restored readers. A
  // generated parent must never enter the bounded authored flood queue.
  const authored:RegionMap[]=[]
  // validateCiv writes its version even when already current.
  validateWorld({...w,civ:{...w.civ}},(r,i)=>{
    const d=spec(r),index=ground(r)
    only(r,'id pack width height seed rng clock terrain beasts fields bolts patches influence controller'+(Object.hasOwn(r,'ranges')?' ranges':'')+(Object.hasOwn(r,'roadblocks')?' roadblocks':''))
    ensure(Array.isArray(r.terrain))
    if(!i)ensure(r.id===VALE&&r.pack===null&&r.seed===w.seed&&!index)
    else{
      ensure(r.pack)
      validatePack(authored,r.pack)
    }
    if(Object.hasOwn(r,'ranges')){
      ensure(i===1&&r.id==='wob.frontier:basin'&&index?.sites&&r.width===256&&r.height===256&&
        d.capacity===16&&Array.isArray(r.ranges)&&r.ranges.length===16,'Invalid creature ranges')
      const homes=r.ranges.map(k=>{
        ensure(bounded(k,0,r.width*r.height-1))
        return {x:k%r.width,y:Math.floor(k/r.width)}
      })
      for(const [j,h] of homes.entries())ensure(fixedLanding(r,h)&&
        homes.every((v,k)=>k===j||dist(h,v)>1)&&
        index.sites.every(s=>dist(s,h)>=(s.kind==='habitat'?5:7)),'Unsafe creature range')
    }
    if(index){
      ensure(index.ready&&index.router&&!index.router.restricted&&r.pack&&r.id===r.pack.id+':basin')
      const sites=new Set(index.sites?.map(s=>s.id))
      ensure(d.species.every(b=>!sites.has(b.id)),'Generated landmark ID conflict')
      ensure(!index.objective||index.staticSame?.(index.objective),'Unreachable fixed objective')
      ensure(r.terrain.length===0&&bounded(r.width,128,1000)&&bounded(r.height,128,1000))
      authored.push({id:r.id,pack:r.pack,width:d.width,height:d.height,terrain:r.pack.region.layout})
    }else{
      ensure(!r[reader]&&!Object.hasOwn(r,'roadblocks')&&r.width===d.width&&r.height===d.height)
      validateTerrain(r)
      if(r.pack)ensure(r.terrain.every((row,y)=>r.pack!.region.layout[y]===row))
      authored.push(r)
    }
    for(const q of [...d.camps,...gates(w.regions,r.id)])ensure(fixedLanding(r,q),'Invalid camp or gate in restored terrain.')
    ensure(r.beasts.every(b=>fixedLanding(r,b)),'Unreachable creature in restored terrain.')
  })
  for(const h of w.heroes)ensure(fixedLanding(w.regions.find(r=>r.id===h.regionId)!,h),'Unreachable hero in restored terrain.')
}
