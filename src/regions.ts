import type {Site} from './discovery.ts'
import type {Router,navigate,cancelTrip} from './expeditions.ts'
import type { Region, Beast } from './engine.ts'
import base from '../content/base.json' with { type: 'json' }
import ember from '../content/packs/ember.json' with { type: 'json' }

export const data=base
export const bundled=ember as Pack
export const VALE=base.region.id
export const BASE=base.id+'@'+base.version
export const MAX_REGIONS=8
export type XY={x:number,y:number}
export type Pack=Omit<typeof ember,'api'> & {api:1}
// Only trusted engine code can attach a reader. JSON maps and saves contain rows.
export const reader=Symbol()
export type Ground={key?:string,staticSame?:(to:XY)=>boolean,sites?:Site[],crossings?:(XY & {id?:string})[],cancelTrip?:typeof cancelTrip,router?:Router,navigate?:typeof navigate,readonly ready:boolean,reserved?:ReadonlySet<number>,invalidate?:()=>void,objective?:XY,step:(start:XY,end:XY,blocked?:(q:XY)=>boolean,through?:XY)=>XY|undefined,same:(to:XY,from?:XY)=>boolean,reserve:readonly number[]}
export type Provider=((x:number,y:number)=>string|undefined)&{ground?:Ground}
export type Grid={width:number,height:number,terrain:string[],[reader]?:Provider}
export type RegionMap=Grid & {id:string,pack:Pack|null}
export const spec=(r:RegionMap)=>r.pack?.region??base.region
export const species=(r:RegionMap,i:number)=>i<base.beasts.length?base.beasts[i]:spec(r).species[i-base.beasts.length]
export const camp=(r:RegionMap,i:number)=>spec(r).camps[i]
export const dist=(a:XY,b:XY)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
export const inside=(r:Grid,p:XY)=>Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.y>=0&&p.x<r.width&&p.y<r.height
export function key(r:Grid,p:XY){
  ensure(inside(r,p))
  return p.y*r.width+p.x
}
// Invalid coordinates are walls. A missing cell inside the map is a data error.
// Queue indices and straight segments are already bounded. Only the trusted
// row adapter can use the validation performed at map construction or import.
function cell(r:Grid,x:number,y:number){
  const read=r[reader]
  if(!read){
    const t=r.terrain[y][x]
    ensure(t)
    return t
  }
  const t=read(x,y)
  if(typeof t!=='string'||t.length!==1||!'#O~.,:='.includes(t))throw Error('Invalid or unavailable terrain at '+x+','+y)
  return t
}
export const tile=(r:Grid,p:XY)=>inside(r,p)?cell(r,p.x,p.y):'#'
const walk=(r:Grid,x:number,y:number)=>!'#~O'.includes(cell(r,x,y))
export const open=(r:Grid,p:XY)=>inside(r,p)&&walk(r,p.x,p.y)
// Authored maps have a single validated walking area. A generated reader
// carries its own immutable index through the same transaction as tile reads.
export const ground=(r:Grid)=>r[reader]?.ground
export const reachable=(r:Grid,to:XY,from?:XY)=>ground(r)?.same(to,from)??true
export const landing=(r:Grid,to:XY)=>open(r,to)&&reachable(r,to)
// Only for a previously validated lair or recovery camp. A closed route
// can isolate that location, but a wall or an original pocket is still invalid.
export function fixedLanding(r:Grid,to:XY){
  const index=ground(r)
  return open(r,to)&&(!index||(index.staticSame??index.same)(to))
}
export const clear=(r:Grid,p:XY)=>!'#O'.includes(tile(r,p))
// Validated rosters are bounded and ordered. Read live positions on each query.
// An omitted center covers the region for exploration. Combat supplies a radius.
export function live(r:Region,p?:XY,radius=0){
  if(p&&!inside(r,p))return []
  return r.beasts.filter(b=>!b.spawn&&(!p||dist(p,b)<=radius))
}
export function occupant(r:Region,p:XY,except?:Beast,radius=0){
  if(inside(r,p))for(const b of r.beasts)if(!b.spawn&&b!==except&&Math.abs(p.x-b.x)<=radius&&Math.abs(p.y-b.y)<=radius)return b
}
export function quarry(r:Region,id?:number){
  if(id===undefined||!bounded(id,0,r.beasts.length-1))return
  const b=r.beasts[id]
  if(!b.spawn)return b
}
export function neighbours(r:Grid,p:XY){
  if(!inside(r,p))return []
  return [{x:p.x+1,y:p.y},{x:p.x-1,y:p.y},{x:p.x,y:p.y+1},{x:p.x,y:p.y-1}].filter(a=>open(r,a))
}
// Each pass visits at most width × height cells. The same flood fill validates pack connectivity.
export function flood(r:Grid,start:XY,end?:XY,stats?:{peak:number}){
  // Grid dimensions are bounded at import. Queue cell numbers instead of
  // constructing four coordinate objects for every visited tile.
  const width=r.width,count=width*r.height
  ensure(width<=80&&r.height<=48&&count<=65536&&open(r,start)&&(!end||open(r,end)),'Invalid legacy queue bounds.')
  const origin=key(r,start),target=end?key(r,end):-1
  const seen=new Uint8Array(count),queue=new Uint16Array(count),first=new Uint16Array(count)
  const offsets=[1,-1,width,-width]
  let head=0,tail=1
  queue[0]=origin;seen[origin]=1
  while(head<tail){
    if(stats)stats.peak=Math.max(stats.peak,tail-head)
    const p=queue[head++]
    for(const delta of offsets){
      const n=p+delta
      if(n<0||n>=count||seen[n]||delta===1&&n%width===0||delta===-1&&p%width===0)continue
      if(!walk(r,n%width,Math.floor(n/width)))continue
      seen[n]=1
      first[n]=p===origin?n:first[p]
      if(n===target)return {seen,step:{x:first[n]%width,y:Math.floor(first[n]/width)}}
      queue[tail++]=n
    }
  }
  return {seen,step:undefined}
}
export function nextStep(r:Grid,start:XY,end:XY,blocked?:(q:XY)=>boolean):XY|undefined {
  const index=ground(r)
  if(index)return index.step(start,end,blocked)
  if(!open(r,end)||!open(r,start)||!dist(start,end))return
  // A clear horizontal-then-vertical walk is the first shortest path in
  // neighbours() order. Most short pursuits need no queue at all.
  const dx=Math.sign(end.x-start.x),dy=Math.sign(end.y-start.y)
  for(let x=start.x;x!==end.x;x+=dx)if(!walk(r,x+dx,start.y))return flood(r,start,end).step
  for(let y=start.y;y!==end.y;y+=dy)if(!walk(r,end.x,y+dy))return flood(r,start,end).step
  return dx?{x:start.x+dx,y:start.y}:{x:start.x,y:start.y+dy}
}
export function gates(regions:RegionMap[],id:string){
  const out:(XY&{to:string,arrival:XY})[]=[]
  for(const r of regions)if(r.pack){
    const l=r.pack.link
    if(id===l.from)out.push({...l.exit,to:r.id,arrival:l.entry})
    if(r.id===id)out.push({...l.entry,to:l.from,arrival:l.exit})
  }
  return out
}
export function ensure(ok:unknown,message='Invalid or incompatible world. No save was changed.'):asserts ok{
  if(!ok)throw Error(message)
}
export function validateTerrain(r:Grid){
  ensure(Array.isArray(r.terrain)&&r.terrain.length===r.height&&r.terrain.every(row=>
    typeof row==='string'&&row.length===r.width&&/^[#O~.,:=]+$/.test(row)))
  for(let x=0;x<r.width;x++)ensure(!open(r,{x,y:0})&&!open(r,{x,y:r.height-1}))
  for(let y=1;y<r.height-1;y++)ensure(!open(r,{x:0,y})&&!open(r,{x:r.width-1,y}))
}
export function connected(r:Grid,start:XY){
  ensure(open(r,start))
  const seen=flood(r,start).seen
  for(let y=1;y<r.height-1;y++)for(let x=1;x<r.width-1;x++){
    ensure(!open(r,{x,y})||seen[y*r.width+x],'Isolated walkable cell.')
  }
}
export function only(o:object,props:string){
  ensure(o&&typeof o==='object'&&!Array.isArray(o))
  const names=props.split(' ')
  ensure(Object.keys(o).length===names.length&&names.every(n=>Object.hasOwn(o,n)),'Unexpected or missing pack field.')
}
export const bounded=(v:number,min:number,max:number)=>Number.isSafeInteger(v)&&v>=min&&v<=max
export const label=(s:string)=>typeof s==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9 .'-]{0,23}$/.test(s)
export const namespace=(s:string)=>typeof s==='string'&&s.length<48&&/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/.test(s)
export function catalogue(regions:RegionMap[]){
  const versions=new Map([[base.id,base.version]])
  const definitions=new Map<string,object>()
  const register=(item:{id:string})=>{
    ensure(!definitions.has(item.id),'Duplicate content ID.')
    definitions.set(item.id,item)
  }
  for(const item of [...base.elements,...base.beasts,...base.factions,base.region])register(item)
  for(const r of regions)if(r.pack){
    const p=r.pack
    ensure(!versions.has(p.id),'Pack already installed.')
    versions.set(p.id,p.version)
    register(p.region)
    for(const beast of p.region.species)register(beast)
  }
  return {versions,definitions}
}
export function validatePack(regions:RegionMap[],p:Pack){
  ensure(regions.length<MAX_REGIONS,'Region limit reached.')
  only(p,'id version api requires author license region link')
  ensure(namespace(p.id)&&p.api===1&&bounded(p.version,1,9999)&&label(p.author)&&label(p.license),'Incompatible map pack.')
  const {versions,definitions}=catalogue(regions)
  ensure(!versions.has(p.id),'Pack already installed.')
  ensure(p.requires&&typeof p.requires==='object'&&!Array.isArray(p.requires)&&p.requires[base.id]===base.version,'Missing base content.')
  for(const [id,v] of Object.entries(p.requires))ensure(versions.has(id)&&versions.get(id)===v,'Missing or incompatible dependency.')
  const d=p.region,l=p.link
  only(d,'id name width height biome capacity camps pool species layout')
  only(l,'from exit entry')
  const parent=regions.find(r=>r.id===l.from)
  ensure(parent&&Object.hasOwn(p.requires,parent.pack?.id??base.id),'Unknown parent region.')
  const claim=(id:string)=>{
    ensure(typeof id==='string'&&id.startsWith(p.id+':')&&/^[a-z][a-z0-9-]{0,23}$/.test(id.slice(p.id.length+1))&&!definitions.has(id),'Invalid content ID.')
    definitions.set(id,{id})
  }
  claim(d.id)
  ensure(label(d.name)&&!regions.some(r=>spec(r).name===d.name)&&['forest','cinder','frost'].includes(d.biome))
  ensure(bounded(d.width,11,80)&&bounded(d.height,9,48)&&d.width/d.height>=1.15&&d.width/d.height<=2.5&&bounded(d.capacity,1,40))
  const grid={width:d.width,height:d.height,terrain:d.layout}
  validateTerrain(grid)
  ensure(Array.isArray(d.camps)&&d.camps.length===base.factions.length)
  for(const point of [...d.camps,l.entry,l.exit])only(point,'x y')
  ensure(open(parent,l.exit)&&open(grid,l.entry)&&d.camps.every(c=>open(grid,c)))
  ensure(!gates(regions,parent.id).some(g=>dist(l.exit,g)===0),'Gate already occupied.')
  ensure(spec(parent).camps.every(c=>dist(c,l.exit)>1)&&d.camps.every(c=>dist(c,l.entry)>1)&&dist(d.camps[0],d.camps[1])>2)
  ensure(flood(parent,camp(parent,0)).seen[key(parent,l.exit)],'Unreachable exit.')
  connected(grid,l.entry)
  let room=0
  for(let y=1;y<d.height-1;y++)for(let x=1;x<d.width-1;x++){
    if(!open(grid,{x,y}))continue
    if(d.camps.every(c=>dist(c,{x,y})>=3)&&dist(l.entry,{x,y})>=2)room++
  }
  ensure(room>=d.capacity,'Insufficient spawn space.')
  ensure(Array.isArray(d.species)&&d.species.length<=8&&Array.isArray(d.pool)&&d.pool.length>0&&d.pool.length<=16)
  for(const b of d.species){
    only(b,'id name hp damage speed xp glyph sprite')
    claim(b.id)
    ensure(label(b.name)&&bounded(b.hp,1,500)&&bounded(b.damage,1,40)&&bounded(b.speed,2,30)&&bounded(b.xp,1,40))
    ensure(typeof b.glyph==='string'&&/^[a-z]$/.test(b.glyph)&&bounded(b.sprite,0,2))
  }
  const allowed=new Set([...base.beasts,...d.species].map(b=>b.id))
  ensure(d.pool.every(id=>allowed.has(id)),'Missing creature definition.')
}
