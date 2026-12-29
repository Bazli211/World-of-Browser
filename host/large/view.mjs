import {region,maxHP,ready} from '../../src/engine.ts'
import {quote} from '../../src/reinforcement.ts'
import {gates,spec,tile,ground,open,reachable} from '../../src/regions.ts'
import {duelFor,ring} from '../../src/arena.ts'
import {creature} from '../../src/extensions.ts'
import {nodes,eligible} from '../../src/skills.ts'
import {visible,neighborhood,stamp} from './pages.mjs'

export function context(w,h){
  const d=duelFor(w,h)
  return d?'arena/'+d.faction+'/'+(w.tick-d.age):h.regionId+'/'+h.visits+'/'+h.falls
}
export function terrain(r,p){
  let cells=''
  for(let y=0;y<p.height;y++){
    for(let x=0;x<p.width;x++)cells+=tile(r,{x:p.x+x,y:p.y+y})
    cells+=' '.repeat(32-p.width)
  }
  return Object.freeze({v:stamp(cells),cells})
}
const point=({x,y})=>({x,y})
import {warning} from '../../src/aim.ts'
import {options,canStudy,rune} from '../../src/runes.ts'
export function project(room,s){
  const w=room.w,h=w.heroes[s.id-1],d=duelFor(w,h)
  const entities={},pages={},self=structuredClone({
    id:h.id,workshop:quote(w,h),level:h.level,xp:h.xp,kills:h.kills,points:h.points,gold:h.gold,ore:h.ore,potions:h.potions,
    mastery:h.mastery,build:h.build,burst:h.burst,cooldown:h.cooldown,guard:h.guard,power:h.power,
    known:room.standard?[]:h.notes?.known??[],contract:h.contract,trial:!d&&ready(w,h)&&w.crowns[h.faction]!==h.id&&!w.duels.some(q=>q.faction===h.faction),
    learn:d?[]:nodes(w).filter(n=>eligible(h,n)&&n.costs[h.build.ranks[n.id]??0]<=h.points).map(n=>n.id)
  })
  if(room.standard)self.path=h.path||''
  const view={ctx:s.ctx,entities,pages,self,crowns:[...w.crowns]}
  if(w.progression){
    const z=d??region(w,h),near=q=>!!d||visible(z,h,q)
    self.soul=structuredClone(h.soul)
    // Accounting evidence belongs to the checkpoint, never to a controller.
    if(self.soul.pending)delete self.soul.pending.latePulse
    self.race=h.race
    self.learn=d?[]:options(h).filter(n=>canStudy(h,n)).map(n=>n.id)
    view.magic={clock:d?d.age:z.clock,
      marks:z.residue.filter(near).map(m=>({...point(m),owner:m.owner,id:m.id,kind:m.kind,end:m.end,pulse:m.pulse})),
      tells:w.heroes.flatMap(a=>{
        const p=a.soul.pending
        if(!p||(duelFor(w,a)??region(w,a))!==z)return []
        return warning(z,a,p.origin,rune(a,p.id),p,near).map(q=>({...point(q),owner:a.id,due:p.due,...(q.beyond&&{beyond:true})}))
      })}
  }
  if(room.standard)view.nav=s.nav??null
  if(d){
    view.area={id:'arena/'+d.faction,name:'Crown trial',width:ring.width,height:ring.height,arena:true}
    for(const f of d.fighters)entities['h'+f.id]={...point(f),hp:f.hp,cap:f.cap,name:w.heroes[f.id-1].name}
    const f=d.fighters.find(f=>f.id===s.id)
    return {...view,age:d.age,pulse:f.pulse,cast:f.cast,shots:d.shots.map(b=>point(b.path[0]))}
  }
  const r=region(w,h),near=o=>visible(r,h,o)
  view.area={id:r.id,name:spec(r).name,width:r.width,height:r.height,arena:false}
  for(const p of neighborhood(r,h))pages[p.key]=terrain(r,p)
  for(const a of w.heroes)if(a.mode!=='dormant'&&a.regionId===r.id&&!duelFor(w,a)&&near(a))
    entities['h'+a.id]={...point(a),hp:a.hp,cap:maxHP(a),name:a.name,life:a.falls}
  for(const b of r.beasts)if(!b.spawn&&near(b)){
    const c=creature(w,r,b)
    entities['b'+b.id]={...point(b),hp:b.hp,cap:c.hp,name:c.name,glyph:c.glyph,life:room.lives.get(r.id)[b.id]}
  }
  if(room.standard){
    view.signs=(ground(r)?.sites??[]).filter(site=>site.kind!=='gate'&&near(site)).map(site=>({
      ...point(site),name:site.name,visited:!!h.notes?.visited.includes(site.id),
      closed:!open(r,site)||!reachable(r,site,h)
    }))
  }
  view.gates=gates(w.regions,r.id).filter(near).map(g=>({...point(g),to:g.to}))
  view.shots=r.bolts.map(b=>b.path[0]).filter(near).map(point)
  view.fields=[...r.fields,...r.patches].filter(near).map(f=>({...point(f),kind:f.kind??'patch'}))
  return view
}
