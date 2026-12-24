// Additional continuation rules for the current generated schema. Run after
// validateGenerated and before closing crossings. Never award or tick here.
import { bounded, clear, dist, ensure, fixedLanding, key, only, open } from '../regions.ts'
import type { XY } from '../regions.ts'
import type { World, Hero, Region } from '../engine.ts'
import { bossOf } from '../extensions.ts'
import { ring } from '../arena.ts'

// A shot retains only the unconsumed suffix of the original rounded line.
// The target may have moved or died. Its *current* position is irrelevant.
function suffix(origin:XY,path:XY[],range:number){
  const end=path.at(-1)!,n=dist(origin,end)
  if(!n)return path.length===1
  if(n>range||n<path.length)return false
  return path.every((p,i)=>{
    const j=n-path.length+i+1
    return p.x===Math.round(origin.x+(end.x-origin.x)*j/n)&&p.y===Math.round(origin.y+(end.y-origin.y)*j/n)
  })
}
function actions(w:World,r:Region){
  const patches=new Set<number>(),shots=new Set<string>()
  for(const p of r.patches){
    only(p,'x y owner end')
    const id=key(r,p)
    ensure(!patches.has(id)&&open(r,p)&&bounded(p.end,r.clock+1,r.clock+35),'Invalid burning patch.')
    patches.add(id)
  }
  for(const b of r.bolts){
    only(b,'path owner target origin')
    only(b.origin,'x y')
    for(const q of b.path)only(q,'x y')
    ensure(fixedLanding(r,b.origin)&&b.path.every(q=>clear(r,q))&&fixedLanding(r,b.path.at(-1)!)&&suffix(b.origin,b.path,6),'Invalid remaining shot path.')
    const id=JSON.stringify([b.owner,key(r,b.origin),...b.path.map(p=>key(r,p))])
    ensure(!shots.has(id),'Duplicate pending shot.')
    shots.add(id)
  }
  for(const b of r.beasts){
    only(b,'id x y kind hp move strike spawn rooted chilled burned source'+(Object.hasOwn(b,'boss')?' boss':'')+(Object.hasOwn(b,'assist')?' assist':''))
    if(Object.hasOwn(b,'assist'))only(b.assist!,'id until')
    ensure(b.move<=r.clock+60&&b.strike<=r.clock+11&&b.rooted<=r.clock+30&&b.chilled<=r.clock+30)
    ensure(b.burned<=r.clock+20&&(!b.burned||b.source>0))
    // Crowding can postpone a boss repeatedly without changing its original
    // deadline. Normal creatures instead set a new retry ten ticks ahead.
    if(b.spawn)ensure(b.boss?b.spawn<=r.clock+600:bounded(b.spawn,r.clock+1,r.clock+34),'Invalid respawn deadline.')
    if(b.boss&&!b.spawn&&!dist(b,bossOf(w,b)))
      ensure(!r.beasts.some(a=>a!==b&&!a.spawn&&!dist(a,b)),'Occupied live lair.')
  }
}
function history(w:World,h:Hero){
  ensure(h.move<=w.tick+2&&h.cooldown<=w.tick+6&&h.burst<=w.tick+60&&h.trial<=w.tick+900&&h.nextTrip<=w.tick+1100,'Invalid hero deadline.')
  if(h.contract)only(h.contract,'place progress')
  const m=w.civ.members[h.id-1]
  if(h.mode==='dormant')ensure(!(m.work||m.shared||m.beaten||m.days))
  only(h.life,'goal battles ties titles')
  const {ties,titles,battles}=h.life
  for(const t of ties)only(t,'id hunts wins losses last')
  let time=w.tick+1
  for(const b of battles){
    only(b,'tick opponent faction outcome')
    const t=ties.find(t=>t.id===b.opponent)
    ensure(b.tick<time&&t&&t.last>=b.tick&&(b.outcome==='lost'?t.losses:t.wins)>0)
    time=b.tick
  }
  time=w.tick
  for(const t of titles){
    only(t,'faction start end')
    ensure((t.end??w.tick)<=time&&(t.start??0)<=time)
    time=t.start??0
  }
  ensure(titles.length<=h.wins)
}
export function validateSimulation(w:World):void{
  for(const r of w.regions)actions(w,r)
  for(const h of w.heroes)history(w,h)
  for(const d of w.duels){
    only(d,'faction age fighters shots')
    ensure(d.age<=w.tick)
    for(const f of d.fighters){
      only(f,'id x y hp cap move cast pulse')
      ensure(f.move<=d.age+4&&f.cast<=d.age+8&&f.pulse<=d.age+35)
    }
    for(const s of d.shots){
      only(s,'side path')
      for(const q of s.path)only(q,'x y')
      // Arena shots omit their origin. Require at least one possible line
      // in the small fixed ring, rather than guessing the fighter's origin.
      let valid=false
      for(let y=0;y<ring.height&&!valid;y++)for(let x=0;x<ring.width&&!valid;x++)
        valid=suffix({x,y},s.path,10)
      ensure(valid&&d.age>0&&s.path.length<=9&&d.fighters[s.side].cast>0,'Invalid arena shot.')
    }
  }
  let time=w.tick
  for(const n of w.news){
    only(n,'time msg')
    ensure(n.time<=time)
    time=n.time
  }
  const c=w.civ,events=[...c.archive,...c.log]
  ensure(new Set(events.map(e=>JSON.stringify(e))).size===events.length,'Duplicate political event.')
  if(c.log.length<64)ensure(c.log.length===c.counts.reduce((a,b)=>a+b,0),'Missing political event.')
}
