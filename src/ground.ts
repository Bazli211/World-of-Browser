// Experimental generated terrain. No registration in the authored game.
// Immutable input per revision. A loading loop calls slice() once per work unit.
import {ensure,inside,open,reader} from './regions.ts'
import type {XY} from './regions.ts'

type Plan={id:string,width:number,height:number,seed:number,version:number}
type Source=(cx:number,cy:number)=>Uint8Array|undefined
type Mode='sparse'|'mask'|'local'
type Edge={sides:Uint16Array,names:Uint32Array}
const WALL=-1
const unavailable=()=>{throw Error('Connectivity unavailable')}

export function labelPage(bytes:Uint8Array,width:number,height:number,labels:Uint16Array,todo:Uint16Array){
  ensure(bytes instanceof Uint8Array&&bytes.length===1024,'Malformed page')
  labels.fill(0)
  let top=0,name=0
  function visit(i:number){
    if(labels[i])return
    const b=bytes[i]
    if(b===35||b===79||b===126)return
    ensure(b===46||b===44||b===58||b===61,'Malformed terrain')
    labels[i]=name;todo[top++]=i
  }
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const k=y*32+x
    if(labels[k])continue
    name=k+1
    visit(k)
    while(top){
      const i=todo[--top]
      if(i%32)visit(i-1)
      if(i%32+1<width)visit(i+1)
      if(i>=32)visit(i-32)
      if((i>>5)+1<height)visit(i+32)
    }
  }
}

export function prepareGround(p:Plan,version:number,entry:XY,required:readonly XY[],source:Source,
  read:(x:number,y:number)=>string|undefined,mode:Mode='sparse',order?:number[],
  observe?:(id:number,labels:Uint16Array)=>void){
  const {width:w,height:h}=p
  ensure([w,h].every(v=>Number.isInteger(v)&&v>0&&v<=1000)&&inside(p,entry)&&required.every(q=>inside(p,q)))
  ensure([version,p.version,p.seed].every(v=>Number.isSafeInteger(v)&&v>=0))
  ensure(required.length<=256&&['sparse','mask','local'].includes(mode))
  const key=JSON.stringify([p.id,p.seed,p.version,version,w,h,'walk4',entry.x,entry.y])
  const cols=Math.ceil(w/32),rows=Math.ceil(h/32),count=cols*rows
  const pages=Uint16Array.from({length:count},(_,i)=>i)
  if(order){
    ensure(order.length===count&&new Set(order).size===count&&order.every(i=>Number.isInteger(i)&&i>=0&&i<count))
    pages.set(order)
  }
  const grid={width:w,height:h,[reader]:read}
  const sides:Edge[]=[],exceptions:Uint32Array[]=[],local:Uint32Array[]=[]
  const mask=mode==='mask'?new Uint8Array(Math.ceil(w*h/8)):undefined
  // Names are one plus a world index, reserving zero for solid cells.
  const parent=new Map<number,number>(),rank=new Map<number,number>(),minimum=new Map<number,number>()
  let labels=new Uint16Array(1024),todo=new Uint16Array(1024)
  let cursor=0,hot=-1,main=0,error=false,discarded=false
  const reserve:number[]=[]
  const stats={pages:count,processed:0,groups:0,excluded:0,peakBuffers:pages.byteLength+4096+(mask?.byteLength??0),retainedBuffers:0,maxNodes:0}
  let buffers=stats.peakBuffers
  function account(change:number){
    buffers+=change
    stats.peakBuffers=Math.max(stats.peakBuffers,buffers)
  }
  function find(a:number){
    while(parent.get(a)!==a){
      const b=parent.get(a)
      ensure(b!==undefined,'Changed terrain revision')
      parent.set(a,parent.get(b!)!)
      a=b!
    }
    return a
  }
  function join(a:number,b:number){
    if(!a||!b)return
    a=find(a);b=find(b)
    if(a===b)return
    if(rank.get(a)!<rank.get(b)!)[a,b]=[b,a]
    parent.set(b,a)
    if(rank.get(a)===rank.get(b))rank.set(a,rank.get(a)!+1)
    minimum.set(a,Math.min(minimum.get(a)!,minimum.get(b)!))
  }
  function process(id:number,bytes:Uint8Array){
    const cx=id%cols,cy=Math.floor(id/cols),x0=cx*32,y0=cy*32
    const width=Math.min(32,w-x0),height=Math.min(32,h-y0)
    labelPage(bytes,width,height,labels,todo)
    const world=(i:number)=>(y0+(i>>5))*w+x0+i%32
    if(cursor<count){
      observe?.(id,labels)
      // Only the local groups touching a seam need a union node.
      const sidesHere=new Uint16Array(128),names=[0]
      const boundary=new Map<number,number>()
      for(let i=0;i<1024;i++)if(labels[i]===i+1)stats.groups++
      function mark(offset:number,i:number){
        const k=labels[i]
        if(!k)return
        if(!boundary.has(k)){
          const name=world(k-1)+1
          boundary.set(k,names.length);names.push(name)
          parent.set(name,name);minimum.set(name,name);rank.set(name,0)
        }
        sidesHere[offset]=boundary.get(k)!
      }
      for(let x=0;x<width;x++){mark(x,x);mark(64+x,(height-1)*32+x)}
      for(let y=0;y<height;y++){mark(32+y,y*32+width-1);mark(96+y,y*32)}
      const edge={sides:sidesHere,names:Uint32Array.from(names)}
      sides[id]=edge
      account(edge.sides.byteLength+edge.names.byteLength)
      function meet(n:number,a:number,b:number){
        const other=sides[n]
        if(other)for(let i=0;i<32;i++)join(names[sidesHere[a+i]],other.names[other.sides[b+i]])
      }
      if(cy)meet(id-cols,0,64)
      if(cx+1<cols)meet(id+1,32,96)
      if(cy+1<rows)meet(id+cols,64,0)
      if(cx)meet(id-1,96,32)
      stats.maxNodes=parent.size
      if(cursor+1===count)sides.length=0
      return
    }
    // Re-read each immutable page after *all* seams have been reconciled.
    if(cursor===count){
      const k=labels[(entry.y%32)*32+entry.x%32]-1
      ensure(k>=0,'Invalid entry')
      const name=world(k)+1
      main=parent.has(name)?minimum.get(find(name))!:name
    }
    for(const q of required)if((q.y>>5)*cols+(q.x>>5)===id){
      const k=labels[(q.y%32)*32+q.x%32]-1
      const name=world(k)+1
      ensure(k>=0&&(parent.has(name)?minimum.get(find(name))!:name)===main,'Unreachable required site')
    }
    const pairs:number[]=[],roots:number[]=[]
    for(let i=0;i<1024;i++){
      const k=labels[i]
      if(!k)continue
      const name=world(k-1)+1
      const group=parent.has(name)?minimum.get(find(name))!:name
      if(mode==='local'&&k===i+1)roots.push(i,group)
      if(group!==main){
        stats.excluded++
        if(mode!=='local')pairs.push(i,group)
      }else{
        const at=world(i)
        if(mask)mask[at>>>3]|=1<<(at%8)
        // Entry page first, then stable page and local order.
        if(reserve.length<128)reserve.push(at)
      }
    }
    if(pairs.length){exceptions[id]=Uint32Array.from(pairs);account(pairs.length*4)}
    if(roots.length){local[id]=Uint32Array.from(roots);account(roots.length*4)}
  }
  function lookup(list:Uint32Array|undefined,k:number,fallback:number){
    if(!list)return fallback
    let a=0,b=list.length/2
    while(a<b){
      const i=(a+b)>>1
      if(list[i*2]===k)return list[i*2+1]
      if(list[i*2]<k)a=i+1
      else b=i
    }
    return fallback
  }
  function component(q:XY){
    if(discarded||error||cursor!==2*count)return unavailable()
    if(!inside(grid,q))return WALL
    const {x,y}=q,at=y*w+x
    if(mask&&(mask[at>>>3]&(1<<(at%8))))return main-1
    const cx=x>>5,cy=y>>5,id=cy*cols+cx,i=(y%32)*32+x%32
    if(mode==='local'){
      if(hot!==id){
        const bytes=source(cx,cy)
        if(!bytes)return unavailable()
        hot=-1
        labelPage(bytes,Math.min(32,w-cx*32),Math.min(32,h-cy*32),labels,todo)
        hot=id
      }
      if(!labels[i])return WALL
      return lookup(local[id],labels[i]-1,0)-1
    }
    if(!open(grid,q))return WALL
    return lookup(exceptions[id],i,main)-1
  }
  function same(to:XY,from?:XY){
    const group=component(to)
    return group!==WALL&&group===(from?component(from):main-1)
  }
  function slice(){
    if(error||discarded)return unavailable()
    if(cursor===count*2)return true
    // Resolve the entry first in the second pass, including interior groups.
    const first=(entry.y>>5)*cols+(entry.x>>5)
    const id=cursor<count?pages[cursor]:cursor===count?first:cursor-count<=first?cursor-count-1:cursor-count
    const cx=id%cols,cy=Math.floor(id/cols)
    const bytes=source(cx,cy)
    if(!bytes)return false
    try{
      if(cursor===count){
        buffers=pages.byteLength+4096+(mask?.byteLength??0)
      }
      process(id,bytes)
      cursor++;stats.processed++
      if(cursor===count*2){
        parent.clear();minimum.clear();rank.clear()
        if(mode!=='local'){labels=todo=new Uint16Array(0);account(-4096)}
        stats.retainedBuffers=buffers
        return true
      }
      return false
    }catch(e){error=true;throw e}
  }
  // Future interaction sites can be solid or stand across a barrier. The
  // caller supplies range and the legal line/occupancy rule for the action.
  function approach(from:XY,target:XY,radius:number,legal:(q:XY)=>boolean){
    ensure(Number.isInteger(radius)&&radius>=0&&radius<=6&&inside(grid,target))
    for(let y=target.y-radius;y<=target.y+radius;y++)
      for(let x=target.x-radius;x<=target.x+radius;x++){
        const q={x,y}
        if(same(q,from)&&legal(q))return q
      }
  }
  // Local steering only. Re-evaluate transient occupancy on each attempt.
  // No route or failed search can survive a terrain revision or a lost tick.
  // Optional probe follows the same tie order as a real walk. A short
  // prefix at the search bound is not proof of crossing the requested tile.
  function step(start:XY,end:XY,blocked?:(q:XY)=>boolean,through?:XY){
    if(!same(end,start)||start.x===end.x&&start.y===end.y)return
    const origin=start.y*w+start.x,target=end.y*w+end.x
    const crossed=through&&new Set<number>()
    const first=new Map([[origin,origin]])
    const point=(i:number)=>({x:i%w,y:Math.floor(i/w)})
    const dx=Math.sign(end.x-start.x),dy=Math.sign(end.y-start.y)
    const allowed=(q:XY)=>open(grid,q)&&(!blocked||!blocked(q))
    // Fast axis-aligned steering has a fixed lookahead.
    if((!dx||!dy)&&Math.abs(end.x-start.x)+Math.abs(end.y-start.y)<=96){
      let x=start.x,y=start.y,passed=false
      while(x!==end.x||y!==end.y){
        x+=dx;y+=dy
        if(!allowed({x,y}))break
        if(through&&x===through.x&&y===through.y)passed=true
        if(x===end.x&&y===end.y)return !through||passed?{x:start.x+dx,y:start.y+dy}:undefined
      }
    }
    let best=origin,distance=Math.abs(end.x-start.x)+Math.abs(end.y-start.y)
    // At distance one the axis check just rejected the destination. No
    // other square can improve on one, including at the search bound.
    if(distance===1)return
    for(const [i,via] of first){
      for(const j of [i+1,i-1,i+w,i-w]){
        if(j<0||j>=w*h||first.has(j)||Math.abs(i%w-j%w)+Math.abs(Math.floor(i/w)-Math.floor(j/w))!==1)continue
        const q=point(j)
        if(!allowed(q))continue
        const hop=i===origin?j:via
        if(through&&(j===through.y*w+through.x||crossed!.has(i)))crossed!.add(j)
        if(j===target)return !crossed||crossed.has(j)?point(hop):undefined
        first.set(j,hop)
        const d=Math.abs(q.x-end.x)+Math.abs(q.y-end.y)
        if(d<distance){distance=d;best=hop}
        if(first.size===4096)return through||best===origin?undefined:point(best)
      }
    }
  }
  return {key,slice,component,same,step,approach,stats,reserve,
    invalidate(){discarded=true},
    get ready(){return !discarded&&!error&&cursor===count*2},
    get progress(){return {completed:cursor,total:count*2,failed:error||discarded}}}
}
