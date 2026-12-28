// Fresh games use the F.1 content catalogue, without the prepared duel or grants.
import { awaken } from './runes.ts'
import { createWorld, install, switchHero } from './engine.ts'
import { bundled, ensure, ground, dist } from './regions.ts'
import type { Hero, Region } from './engine.ts'
import { stagePack } from './storage.ts'
import { stageRegion } from './generated.ts'
import { propose } from './encounters.ts'
import { landscape } from './landscape.ts'
import moon from '../content/packs/moonrise.json' with { type: 'json' }
import way from '../content/packs/wayfarer.json' with { type: 'json' }

export function prepareFrontier(seed:number,size:number,name:string,race:number,affinity:number,shared=false,
  policy:'legacy'|'encounters'='encounters',runes=false,guestRace=0){
  ensure(typeof runes==='boolean'&&(guestRace===0||guestRace===1)&&(!guestRace||runes),'Invalid era or origin')
  ensure(policy==='legacy'||policy==='encounters','Unknown creation policy')
  ensure([128,256,1000].includes(size),'Choose a supported Basin size.')
  const plan=landscape(seed,size,size),pack=structuredClone(bundled)
  pack.id='wob.frontier'
  pack.region={id:plan.id,name:'Basin',biome:'forest',capacity:16,width:40,height:20,
    camps:[{x:5,y:10},{x:29,y:10}],species:[],pool:['wob.base:mossling','wob.base:nightwing','wob.base:briar-wolf'],
    layout:Array.from({length:20},(_,i)=>i===0||i===19?'#'.repeat(40):'#'+'.'.repeat(38)+'#')}
  pack.link.exit={x:10,y:10}
  let w=createWorld(seed,name,race,affinity)
  install(w,pack)
  install(w,bundled)
  // Classic staging is valid only before any reader has been attached.
  w=stagePack(stagePack(w,moon),way)
  if(shared)ensure(switchHero(w,{name:'Mira',race:guestRace,affinity:1},'auto'))
  ensure(switchHero(w,{name:name.toLowerCase()==='arden'?'Kara':'Arden',race:0,affinity:2},'auto'))
  ensure(switchHero(w,{id:1},'auto'))
  const stage=stageRegion(w,w.regions[1],plan,true)
  return {stage,finish(){
    // This draft is not published by stage.commit. Only finish returns it.
    // Restored games and generic terrain rebuilds never enter this path.
    const r=stage.commit()
    if(policy==='encounters'){
      const result=propose(w,r,plan,size===1000)
      if(result){
        result.points.forEach((v,i)=>Object.assign(r.beasts[i],v))
        if(size===256)r.ranges=result.points.map(t=>t.y*size+t.x)
        Object.assign(ground(r)!,{placement:policy})
      }
    }
    if(runes)awaken(w)
    return w
  }}
}

// Called for controlled seats only on a completed step. The map shows road
// signs, while the visit list requires the hero to stand on the actual tile.
export function signpost(r:Region,h:Hero,guest=false){
  if(h.mode!==(guest?'auto':'active')||h.regionId!==r.id)return
  const site=ground(r)?.sites?.find(s=>s.kind!=='gate'&&!dist(h,s))
  if(!site)return
  const notes=h.notes??={known:[],visited:[]}
  if(notes.visited.includes(site.id))return
  if(!notes.known.includes(site.id))notes.known.unshift(site.id)
  notes.visited.unshift(site.id)
  if(notes.known.length>24)notes.known.pop()
  if(notes.visited.length>24)notes.visited.pop()
  return site
}
