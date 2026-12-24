// Surface changes never change a component, route edge or crossing cell.
// Query the underlying reader even on a hit, so missing terrain still aborts.
import { bounded, ensure, gates, ground, inside, only, reader, spec } from '../regions.ts'
import type { Ground, XY } from '../regions.ts'
import type { Region, World } from '../engine.ts'
import { landscape } from '../landscape.ts'
import { bossesIn } from '../extensions.ts'

type Plan=ReturnType<typeof landscape>
type Edit=XY & {tile:string}
type Chunk={cx:number,cy:number,cells:[number,string][]}
type RecordSet={region:string,seed:number,revision:number,part:number,closed:string[],chunks:Chunk[]}
type Overlay={plan:Plan,values:Map<number,string>}
const overlays=new WeakMap<Ground,Overlay>()
const address=(x:number,y:number)=>(y>>5)*32768+(x>>5)*1024+(y%32)*32+x%32
export function locate(r:Region,q:XY){
  ensure(inside(r,q),'Outside region')
  return {cx:q.x>>5,cy:q.y>>5,offset:address(q.x,q.y)%1024}
}
function protectedTiles(w:World,r:Region,p:Plan){
  return new Set([...p.sites,...spec(r).camps,...gates(w.regions,r.id),...bossesIn(w,r)].flatMap(s=>{
    const pos=address(s.x,s.y)
    return 'kind' in s&&(s.kind==='pass'||s.kind==='bridge')?
      [address(s.x-1,s.y),pos,address(s.x+1,s.y)]:[pos]
  }))
}
function check(p:Plan,excluded:Set<number>,x:number,y:number,value:string){
  ensure(inside(p,{x,y}),'Invalid padded offset')
  const base=p.read(x,y)
  ensure(!excluded.has(address(x,y))&&(base==='.'||base===':')&&(value==='.'||value===':'),'Unsupported surface edit')
  return base
}
export function editSurface(w:World,r:Region,edits:Edit[]){
  const index=ground(r),source=r[reader]
  ensure(w.regions.includes(r)&&index?.ready&&source&&edits.length<=32768)
  const old=overlays.get(index)
  const plan=old?.plan??landscape(r.seed,r.width,r.height,r.pack!.id)
  const excluded=protectedTiles(w,r,plan),values=new Map(old?.values)
  const seen=new Set<number>()
  for(const {x,y,tile} of edits){
    const base=check(plan,excluded,x,y,tile),key=address(x,y)
    ensure(!seen.has(key),'Conflicting surface edits')
    seen.add(key)
    ensure(source(x,y),'Missing terrain')
    if(tile===base)values.delete(key)
    else values.set(key,tile)
  }
  if(old){old.values=values;return}
  attach(r,plan,values)
}
function attach(r:Region,plan:Plan,values:Map<number,string>){
  const index=ground(r)!,source=r[reader]!
  const layer={plan,values}
  overlays.set(index,layer)
  r[reader]=Object.assign((x:number,y:number)=>{
    const original=source(x,y)
    return original&&(layer.values.get(address(x,y))??original)
  },{ground:index})
}
// Page exports use the same overlay. Seam masks remain valid by construction.
export function surfaceChunk(r:Region,cx:number,cy:number){
  const layer=overlays.get(ground(r)!)
  const p=layer?.plan??landscape(r.seed,r.width,r.height,r.pack!.id)
  const chunk=p.chunk(cx,cy)
  for(let i=0;i<1024;i++){
    const v=layer?.values.get((cy*32+cx)*1024+i)
    if(v)chunk.bytes[i]=v.charCodeAt(0)
  }
  return chunk
}
export function changes(r:Region){
  const chunks:Chunk[]=[],parts:RecordSet[]=[]
  const overlay=overlays.get(ground(r)!)
  if(overlay)for(const [key,tile] of [...overlay.values].sort(([a],[b])=>a-b)){
    const cx=(key>>10)%32,cy=key>>15
    if(chunks.at(-1)?.cx!==cx||chunks.at(-1)?.cy!==cy)chunks.push({cx,cy,cells:[]})
    chunks.at(-1)!.cells.push([key%1024,tile])
  }
  if(chunks.length||r.roadblocks?.length)for(let part=0;part*32<Math.max(1,chunks.length);part++)
    parts.push({region:r.id,seed:r.seed,revision:0,part,closed:part?[]:r.roadblocks??[],chunks:chunks.slice(part*32,part*32+32)})
  return parts
}
// A changed surface swaps its map exactly once. Never key the cache only on
// time, since edits or reopened crossings may be committed on the same tick.
const encoded=new WeakMap<Ground,{identity:string,values?:Map<number,string>,parts:string[]}>()
export function surfaceBodies(r:Region){
  const index=ground(r)
  if(!index){ensure(!Object.hasOwn(r,'roadblocks'));return []}
  const values=overlays.get(index)?.values
  const identity=JSON.stringify([r.id,r.seed,r.roadblocks])
  const previous=encoded.get(index)
  if(previous?.identity===identity&&previous.values===values)return previous.parts
  const parts=changes(r).map(b=>JSON.stringify(b))
  encoded.set(index,{identity,values,parts})
  return parts
}
export function restoreChanges(w:World,r:Region,p:Plan,parts:RecordSet[]){
  let last=-1
  const values=new Map<number,string>()
  const excluded=protectedTiles(w,r,p)
  for(const [i,rec] of parts.entries()){
    only(rec,'region seed revision part closed chunks')
    const {closed,chunks}=rec
    ensure(rec.region===r.id&&rec.seed===r.seed&&rec.revision===p.revision&&rec.part===i)
    ensure(Array.isArray(closed)&&closed.length<=(i?0:6)&&closed.every((id,j)=>typeof id==='string'&&(!j||id>closed[j-1])))
    ensure(Array.isArray(chunks)&&bounded(chunks.length,i===parts.length-1?0:32,32)&&(chunks.length||closed.length))
    for(const block of chunks){
      only(block,'cx cy cells')
      const {cx,cy,cells}=block
      ensure(bounded(cx,0,31)&&bounded(cy,0,31)&&cy*32+cx>last&&Array.isArray(cells)&&bounded(cells.length,1,1024))
      last=cy*32+cx
      let previous=-1
      for(const item of cells){
        ensure(Array.isArray(item)&&item.length===2&&bounded(item[0],previous+1,1023))
        const [offset,tile]=item,x=cx*32+offset%32,y=cy*32+(offset>>5)
        ensure(check(p,excluded,x,y,tile)!==tile,'Redundant edit')
        previous=offset
        values.set(address(x,y),tile)
      }
    }
  }
  if(values.size)attach(r,p,values)
  return parts[0].closed
}
