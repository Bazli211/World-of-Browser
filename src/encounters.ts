// Plan against the private, fully populated draft. No movement, clock or RNG
// writes here. Keep every original position reserved until its owner moves.
import {dist,gates,ground,landing,clear,species,ensure} from './regions.ts'
import {bossesIn} from './extensions.ts'
import type {Region,World,Beast} from './engine.ts'
import type {XY} from './regions.ts'
import type {landscape} from './landscape.ts'

type Plan=ReturnType<typeof landscape>
type Zone=XY & {name:string,vertical?:boolean,side?:number}
function mix(x:number){
  x=Math.imul(x^(x>>>16),0x7feb352d)
  x=Math.imul(x^(x>>>15),0x846ca68b)
  return (x^(x>>>16))>>>0
}
function zones(p:Plan,spread:boolean){
  const get=(key:string)=>p.sites.find(s=>s.id==='wob.frontier:'+key)!
  const n=get('hollow'),q=get('quarry'),s=get('spire'),a=get('alder')
  const slots:Zone[]=[
    {name:'East trail',x:42,y:8},
    {name:'West trail',x:14,y:a.y,vertical:true},
    ...p.sites.filter(t=>t.kind==='bridge'||t.kind==='pass').map((t,i)=>({
      name:t.name,x:t.x,y:t.y+(spread?0:i===1?-13:i===4?13:0),side:i%2?-1:1})),
    ...p.habitats.map(h=>({name:h.name,x:h.x+(!spread&&h.x>n.x?5:0),y:h.y+(spread?-6:7)})),
    {name:n.name,x:n.x+(spread?-Math.floor(p.width/12):18),y:n.y+(spread?0:10)},
    {name:q.name,x:q.x+11,y:q.y},
    {name:s.name,x:s.x,y:spread?a.y:a.y+8,vertical:true},
    {name:'Uplands',x:Math.floor(p.width*(spread ? .30 : .55)),y:Math.floor(n.y/2)},
    {name:'Lowlands',x:Math.floor(p.width*.85),y:Math.floor(p.height*.90)}
  ]
  return slots
}
export function propose(w:World,r:Region,p:Plan,spread=false,reject?:(zone:string,reason:string)=>void){
  const ordinary=r.beasts.filter(b=>!b.boss)
  ensure(ordinary.length===16&&ordinary.every((b,i)=>b.id===i&&!b.spawn)&&r.width===p.width&&r.height===p.height&&r.id===p.id)
  const points=ordinary.map(({x,y})=>({x,y}))
  if(p.width===128)return {points,slots:[],fallback:0}
  const slots=zones(p,spread),ids=new Map<number,Beast>(),used=new Set<number>()
  const matches=p.habitats.map((s,i)=>({i:i+8,choices:ordinary.filter(b=>s.species.includes(species(r,b.kind).id))}))
  for(const {i,choices} of matches.sort((a,b)=>a.choices.length-b.choices.length)){
    const b=choices.find(b=>!used.has(b.id))
    if(b){ids.set(i,b);used.add(b.id)}
  }
  const safe=[...gates(w.regions,r.id),...p.sites.filter(s=>s.kind!=='habitat')]
  const actors=w.heroes.filter(h=>h.regionId===r.id&&h.mode!=='dormant')
  const blocked=[...bossesIn(w,r),...r.beasts.filter(b=>b.boss&&!b.spawn),...r.bolts.flatMap(b=>b.path)]
  const index=ground(r)!
  function reason(b:Beast,v:XY){
    if(!landing(r,v))return 'terrain'
    if(safe.some(t=>dist(t,v)<=6)||p.habitats.some(t=>dist(t,v)<5))return 'buffer'
    if(actors.some(a=>dist(a,v)<3)||points.some((a,i)=>i!==b.id&&dist(a,v)<2))return 'occupied'
    if(index.reserved?.has(v.y*r.width+v.x)||blocked.some(a=>dist(a,v)<=1))return 'reserved'
    return ''
  }
  let fallback=0
  const proposals=[]
  for(const [i,z] of slots.entries()){
    const b=ids.get(i)??ordinary.find(b=>!used.has(b.id))!
    used.add(b.id)
    const salt=mix(p.seed^Math.imul(i+1,73856093)^Math.imul(b.id+1,19349663)^1)
    // Offset on a shoulder of the corridor. Require a reachable, visible
    // approach on the same bank. Water is transparent to bolts, not walkers.
    const candidates=Array.from({length:32},(_,j)=>{
      const along=z.side?z.side*(7+j%6):j%5-2
      const offset=(2+(j>>3))*(j%8<4?1:-1)
      const x=z.x+(z.vertical?0:along),y=z.y+(z.vertical?along:0)
      const v={x:x+(z.vertical?offset:0),y:y+(z.vertical?0:offset)}
      return {v,x,y,rank:mix(salt^j)}
    }).sort((a,b)=>a.rank-b.rank||a.v.y-b.v.y||a.v.x-b.v.x)
    let chosen:XY|undefined
    for(const {v,x,y} of candidates){
      let why=reason(b,v)
      if(!why)for(let k=0;k<dist(v,{x,y});k++){
        const t={x:x+k*Math.sign(v.x-x),y:y+k*Math.sign(v.y-y)}
        if(!clear(r,t)||!landing(r,t)){why='view';break}
      }
      if(!why){chosen=v;break}
      reject?.(z.name,why)
    }
    if(!chosen){
      fallback++
      chosen=points[b.id]
      if(reason(b,chosen)){
        const free=index.reserve.slice(0,64).map(k=>({x:k%r.width,y:Math.floor(k/r.width)})).find(t=>!reason(b,t))
        if(!free)return undefined
        chosen=free
      }
    }
    points[b.id]=chosen
    proposals.push({zone:z.name,id:b.id,...chosen,matched:i<8||i>10||ids.has(i)})
  }
  ensure(ordinary.every(b=>!reason(b,points[b.id])),'Stale placement')
  return {points,slots:proposals,fallback}
}
