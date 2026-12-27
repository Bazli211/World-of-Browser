// Generated regions only. A graph vertex is a page-local four-neighbor
// component. A crossing joins the two specific labels at an open seam.
import {labelPage} from './ground.ts'
import {ensure,inside} from './regions.ts'
import type {XY} from './regions.ts'

type Source=(cx:number,cy:number)=>Uint8Array|undefined
export function routes(width:number,height:number,page:Source,base?:{edges:Uint16Array[],walls:Set<number>}){
  const cols=Math.ceil(width/32)
  let closed=base?.walls??new Set<number>(),revision=0
  const faces:Uint16Array[]=base?.edges.slice()??[]
  const dx=[1,-1,0,0],dy=[0,0,1,-1]
  const stride=[1,-1,cols,-cols]
  const pageId=(q:XY)=>(q.y>>5)*cols+(q.x>>5)
  const cell=(q:XY)=>32*(q.y&31)+(q.x&31)
  const vertex=(id:number,label:number)=>id*1024+label-1
  const stats={searches:0,expanded:0,local:0,loads:0,peakGraph:0,peakLocal:0}
  // Store just the faces. Reconstruct interiors on demand from the pinned
  // page source. Cache contents influence work only, never tie breaking.
  const interiors=new Map<number,Uint16Array>()
  const fields=new Map<number,Map<number,number>>()
  const queue=new Uint16Array(1024),first=new Int16Array(1024)
  function put<T>(cache:Map<number,T>,key:number,value:T){
    if(cache.size>=8)cache.delete(cache.keys().next().value!)
    cache.set(key,value)
    return value
  }
  function boundary(labels:Uint16Array){
    const sides=new Uint16Array(128)
    for(let i=0;i<32;i++){
      sides[i]=labels[32*i+31];sides[32+i]=labels[32*i]
      sides[64+i]=labels[992+i];sides[96+i]=labels[i]
    }
    return sides
  }
  function observe(id:number,labels:Uint16Array){
    faces[id]=boundary(labels)
  }
  function labelsFor(id:number,barriers:Set<number>){
    const cx=id%cols,cy=Math.floor(id/cols),b=page(cx,cy)
    ensure(b,'Route page unavailable')
    const bytes=barriers.size?b.slice():b
    for(const k of barriers){
      const q={x:k%width,y:Math.floor(k/width)}
      if(pageId(q)===id)bytes[cell(q)]=35
    }
    const labels=new Uint16Array(1024)
    labelPage(bytes,Math.min(32,width-cx*32),Math.min(32,height-cy*32),labels,queue)
    return labels
  }
  // Collect the replacement faces first. A failed page read leaves the
  // previous graph, restrictions and revision fully usable.
  function restrict(points:XY[]){
    const next=new Set(points.map(q=>q.y*width+q.x))
    const dirty=new Set<number>()
    for(const k of new Set([...closed,...next]))if(next.has(k)!==closed.has(k))
      dirty.add(pageId({x:k%width,y:Math.floor(k/width)}))
    if(!dirty.size)return
    const changes=[...dirty].map(id=>({id,face:boundary(labelsFor(id,next))}))
    for(const change of changes)faces[change.id]=change.face
    closed=next;revision++
    interiors.clear();fields.clear()
  }
  function interior(id:number){
    const warm=interiors.get(id)
    if(warm)return warm
    const labels=labelsFor(id,closed)
    stats.loads++
    return put(interiors,id,labels)
  }
  function across(id:number,d:number,i:number){
    if(d===0&&id%cols===cols-1||d===1&&id%cols===0)return -1
    const other=id+stride[d]
    const label=faces[other]?.[32*(d^1)+i]
    return label?vertex(other,label):-1
  }
  // Reverse BFS gives each group a strictly decreasing distance to the
  // destination. Multiple legal doors to the next group remain available.
  function distances(target:number){
    const cached=fields.get(target)
    if(cached)return cached
    stats.searches++
    const hops=new Map([[target,0]])
    for(const [node,n] of hops){
      const id=node>>10,label=(node&1023)+1
      const face=faces[id]
      for(let i=0;i<128;i++)if(face[i]===label){
        const j=across(id,i>>5,i&31)
        if(j<0||hops.has(j))continue
        if(hops.size>=4096)return
        hops.set(j,n+1)
      }
    }
    stats.expanded+=hops.size
    stats.peakGraph=Math.max(stats.peakGraph,hops.size)
    return put(fields,target,hops)
  }
  function connected(from:XY,to:XY){
    const id=pageId(from),goal=pageId(to)
    const a=interior(id)[cell(from)],b=interior(goal)[cell(to)]
    if(!a||!b)return false
    const here=vertex(id,a),there=vertex(goal,b)
    return here===there||!!distances(there)?.has(here)
  }
  function step(from:XY,to:XY,blocked?:(q:XY)=>boolean,road?:'horizontal'|'vertical',exitTile?:XY){
    const grid={width,height,terrain:[]}
    if(!inside(grid,from)||!inside(grid,to)||from.x===to.x&&from.y===to.y)return
    const id=pageId(from),goal=pageId(to),start=cell(from),end=cell(to)
    const labels=interior(id),dest=interior(goal)[end]
    if(!labels[start]||!dest)return
    const here=vertex(id,labels[start]),there=vertex(goal,dest)
    const hops=here===there?undefined:distances(there)
    const n=here===there?0:hops?.get(here)
    if(n===undefined)return
    const x0=from.x&~31,y0=from.y&~31
    const point=(d:number)=>({x:from.x+dx[d],y:from.y+dy[d]})
    first.fill(-1)
    first[start]=4;queue[0]=start
    let tail=1,other=-1
    let score=Infinity
    const vertical=road==='vertical'
    const axis=vertical?Math.sign((to.y>>5)-(from.y>>5)):Math.sign((to.x>>5)-(from.x>>5))
    for(let k=0;k<tail;k++){
      stats.local++
      stats.peakLocal=Math.max(stats.peakLocal,k+1)
      const i=queue[k],u=i&31,v=i>>5
      for(let d=0;d<4;d++){
        const x=u+dx[d],y=v+dy[d],j=32*y+x
        const exit=x<0||y<0||x>=32||y>=32
        if(exit){
          if(!n||hops?.get(across(id,d,d<2?v:u))!==n-1)continue
        }else if(first[j]!==-1||!labels[j])continue
        if(blocked?.({x:x0+x,y:y0+y}))continue
        const dir=i===start?d:first[i]
        // Keep a fixed axis for the request, independent of moving threats.
        // Only rank downhill exits. BFS breaks ties by shortest legal walk.
        // Unmarked expeditions retain their original first-exit ordering.
        if(exit&&road){
          // Keep aiming at the same opening even if pursuit briefly changes
          // the length of the approach. An alternate axis is a last resort.
          let rank:number
          if(!axis)rank=Math.abs(vertical?y0+y-to.y:x0+x-to.x)
          else rank=(vertical?dy[d]:dx[d])===axis?0:1
          if(rank<score){
            // Report the selected entrance even when the first step runs
            // along the boundary. Callers can check the hop after this one.
            if(exitTile){exitTile.x=x0+x;exitTile.y=y0+y}
            if(!rank)return point(dir)
            other=dir;score=rank
          }
          continue
        }
        if(exit||!n&&j===end)return point(dir)
        first[j]=dir
        queue[tail++]=j
      }
    }
    if(other>=0)return point(other)
  }
  // A live blocker can split the next page immediately beyond a seam.
  // Share immutable faces, replacing just the affected pages in a short-lived
  // copy. Never publish occupancies as closures or cache paths through them.
  function avoid(from:XY,to:XY,points:XY[],road:'horizontal'|'vertical',exitTile?:XY):XY|undefined{
    const overlay=routes(width,height,page,{edges:faces,walls:closed})
    overlay.restrict([...Array.from(closed,k=>({x:k%width,y:Math.floor(k/width)})),...points])
    return overlay.step(from,to,undefined,road,exitTile)
  }
  return {observe,step,avoid,stats,connected,restrict,
    get revision(){return revision},get restricted(){return closed.size>0},
    blocked:(x:number,y:number)=>closed.has(y*width+x),
    evict(){interiors.clear();fields.clear()},
    get footprint(){
      return {pages:interiors.size,fields:fields.size,vertices:[...fields.values()].reduce((a,b)=>a+b.size,0),
        buffers:faces.length*256+interiors.size*2048+4096}
    }}
}
