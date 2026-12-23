import {createWorld} from '../../src/engine.ts'
import {reader} from '../../src/regions.ts'
import {backing,plan} from '../../tools/f05c/region.mjs'

export function air(limit){
  const p=plan(21,1000),w=createWorld(21,'Ira',0,3),r=w.regions[0]
  for(const h of w.heroes.slice(1))h.mode='dormant'
  const h=w.heroes[0],b=r.beasts[15]
  Object.assign(r,{width:1000,height:1000,terrain:[]})
  const read=backing(p,limit).read
  r[reader]=Object.assign(read,{ground:finish(prepare(p,'sparse',undefined,read))})
  Object.assign(h,{x:58,y:47})
  for(const a of r.beasts)if(a!==b)Object.assign(a,{hp:0,spawn:100})
  Object.assign(b,{x:59,y:46,spawn:0,move:50,strike:50})
  return {w,p,r,b,h}
}

// A short dead end and a sealed pair, both within and straddling pages.
// The route between (31,12) and (31,14) must enter page 1 and come back.
export function shapes(){
  const rows=Array.from({length:40},() => Array(67).fill('#'))
  for(let x=1;x<=31;x++)rows[8][x]='.'
  for(let y=8;y<=12;y++)rows[y][31]='.'
  for(const [x,y] of [[2,9],[32,8],[6,4],[7,4],[31,4],[32,4],[32,12],[32,13],[32,14],[31,14],[33,15],[66,20],[0,21]])rows[y][x]='.'
  return rows
}

import {prepareGround} from '../../src/ground.ts'
import {page,cell} from '../../tools/f05c/region.mjs'
export const points=p=>p.sites.map(([,x,y])=>({x,y}))
export const prepare=(p,mode='sparse',order,read=(x,y)=>cell(p,x,y),source=(x,y)=>page(p,x,y))=>
  prepareGround(p,1,points(p)[0],points(p),source,read,mode,order)
export function finish(g){
  for(let i=0;i<g.progress.total&&!g.ready;i++)g.slice()
  if(!g.ready)throw Error('Missing page')
  return g
}
export function fromRows(rows,entry={x:1,y:8},required=[],revision=1,mode='sparse'){
  const read=(x,y)=>rows[y][x],width=rows[0].length,height=rows.length
  const p={id:'test.area:shapes',width,height,seed:1,version:1}
  const source=(cx,cy)=>{
    const b=new Uint8Array(1024)
    for(let i=0;i<1024;i++)b[i]=rows[cy*32+(i>>5)]?.[cx*32+i%32]?.charCodeAt(0)??0
    return b
  }
  return finish(prepareGround(p,revision,entry,required,source,read,mode))
}

// Offline oracle only. Compare the canonical minimum of every island, including
// islands outside playable land. No seam decisions or labelling code shared.
export function oracle(p){
  const n=p.width,ids=new Int32Array(n*n).fill(-2),q=new Uint32Array(n*n)
  for(let i=0;i<ids.length;i++)if('#~O'.includes(cell(p,i%n,Math.floor(i/n))))ids[i]=-1
  for(let start=0;start<ids.length;start++)if(ids[start]===-2){
    let head=0,tail=0
    const offer=i=>{if(ids[i]===-2){ids[i]=start;q[tail++]=i}}
    offer(start)
    while(head<tail){
      const i=q[head++]
      if(i%n)offer(i-1)
      if(i%n<n-1)offer(i+1)
      offer(i-n);offer(i+n)
    }
  }
  return ids
}
