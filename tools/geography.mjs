// Executable F04.3 decisions. No pack, save or protocol change for small worlds.
import {bounded,ensure,namespace,only} from '../src/regions.ts'

export function contentId(id){
  if(typeof id!=='string')return false
  const [pack,name,...extra]=id.split(':')
  return namespace(pack)&&!!name&&!extra.length&&/^[a-z][a-z0-9-]{0,23}$/.test(name)
}
export function address(r,x,y){
  ensure(contentId(r.id)&&bounded(r.width,1,1000)&&bounded(r.height,1,1000))
  ensure(bounded(x,0,r.width-1)&&bounded(y,0,r.height-1))
  const cx=Math.floor(x/32),cy=Math.floor(y/32)
  const u=x-cx*32,v=y-cy*32
  return {region:r.id,cx,cy,u,v,cell:32*v+u,width:Math.min(32,r.width-32*cx),height:Math.min(32,r.height-32*cy)}
}

// A seam is a transition between owners of cells in one region, never a gate.
export function step(r,from,to,walkable){
  address(r,from.x,from.y)
  const a=address(r,to.x,to.y)
  ensure(Math.abs(from.x-to.x)+Math.abs(from.y-to.y)===1)
  return walkable(a)?to:from
}

export function districts(r,sites=[{id:r.id,x:0,y:0,w:r.width,h:r.height}]){
  sites=structuredClone(sites)
  const ledger=new Map()
  for(const s of sites){
    address(r,s.x,s.y)
    ensure(contentId(s.id)&&!ledger.has(s.id)&&bounded(s.w,1,r.width-s.x)&&bounded(s.h,1,r.height-s.y))
    for(const t of sites)if(s!==t)ensure(s.x+s.w<=t.x||t.x+t.w<=s.x||s.y+s.h<=t.y||t.y+t.h<=s.y)
    ledger.set(s.id,{service:0,defense:0})
  }
  return {ledger,credit({x,y},kind){
    address(r,x,y)
    ensure(kind==='service'||kind==='defense')
    const s=sites.find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h)
    if(s)ledger.get(s.id)[kind]++
    return s?.id
  }}
}

// Snapshot participation at the start of the tick. An unresolved shot pins
// exact simulation even if both seats leave. Only the encounter owns its shot.
export function advance(r,state,seats){
  const t=++state.tick
  const active=seats.some(h=>h.region===r.id)
  if(!active&&!state.shot&&t%(state.travellers?3:4))return
  state.clock++
  const shot=state.shot
  if(!shot)return
  if(t>=shot.expires){state.shot=null;return}
  const dest=shot.route.shift()
  shot.pos=step(r,shot.pos,dest,()=>true)
  const target=state.enemies.find(e=>e.hp>0&&e.x===dest.x&&e.y===dest.y)
  if(target){
    state.impacts++
    if(--target.hp===0)state.xp[shot.owner]++
  }
  if(target||!shot.route.length)state.shot=null
}

// Registry records are definitions with stable names. Removing the pack
// leaves durable references intact and disables dependent play until restored.
export function resolveRecords(records,installed){
  const result=new Map()
  for(const rec of records){
    only(rec,'id kind pack version')
    ensure(namespace(rec.pack)&&contentId(rec.id)&&rec.id.startsWith(rec.pack+':')&&!result.has(rec.id))
    ensure(['habitat','recipe','rune','creator'].includes(rec.kind)&&bounded(rec.version,1,9999))
    result.set(rec.id,{...rec,available:installed.get(rec.pack)===rec.version})
  }
  return result
}
