// Offline feasibility test. Deliberately retains labels and an independent full
// raster so every classification can be compared. Never import this in gameplay.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
const root=f=>pathToFileURL(resolve(f)).href
const {plan,page,backing}=await import(root('tools/f05c/region.mjs'))
const {open,reader}=await import(root('src/regions.ts'))
const rows=JSON.parse(readFileSync(new URL('./baseline.json',import.meta.url)))
const result=[]
for(const obs of rows){
  const {n,seed}=obs,p=plan(seed,n),m=Math.ceil(n/32)
  const source={...p,[reader]:backing(p,32).read}
  const oracle=new Uint8Array(n*n),q=new Uint32Array(n*n)
  let head=0,tail=0
  // Independent cardinal BFS directly against the engine walkability predicate.
  function offer(x,y){
    if(x<0||y<0||x>=n||y>=n||oracle[y*n+x])return
    oracle[y*n+x]=open(source,{x,y})?1:2
    if(oracle[y*n+x]===1)q[tail++]=y*n+x
  }
  offer(1,8)
  while(head<tail){
    const k=q[head++],y=Math.floor(k/n),x=k%n
    offer(x-1,y);offer(x+1,y);offer(x,y-1);offer(x,y+1)
  }
  assert.equal(tail,obs.reachable)
  const ids=Array.from({length:m*m},(_,i)=>i)
  const mixed=ids.slice().sort((a,b)=>(a*173%ids.length)-(b*173%ids.length))
  let control
  for(const order of [ids,ids.slice().reverse(),mixed]){
    const labels=new Uint32Array(n*n),parent=[0],seen=new Set()
    const todo=new Uint16Array(1024)
    function find(i){
      while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
      return i
    }
    function join(i,j){
      if(!labels[i]||!labels[j])return
      const a=find(labels[i]),b=find(labels[j])
      if(a!==b)parent[Math.max(a,b)]=Math.min(a,b)
    }
    for(const id of order){
      const cx=id%m,cy=Math.floor(id/m),x0=cx*32,y0=cy*32
      const w=Math.min(32,n-x0),h=Math.min(32,n-y0),bytes=page(p,cx,cy)
      const grid={width:w,height:h,[reader]:(x,y)=>String.fromCharCode(bytes[y*32+x])}
      const at=(x,y)=>(y+y0)*n+x+x0
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        if(labels[at(x,y)]||!open(grid,{x,y}))continue
        const group=parent.length;parent.push(group)
        let count=0
        function take(a,b){
          if(!open(grid,{x:a,y:b})||labels[at(a,b)])return
          labels[at(a,b)]=group
          todo[count++]=b*32+a
        }
        take(x,y)
        while(count){
          const v=todo[--count],a=v%32,b=v>>5
          take(a-1,b);take(a+1,b);take(a,b-1);take(a,b+1)
        }
      }
      // Join only facing cardinal cells, once the second page arrives.
      for(let y=0;y<h;y++){
        if(cx&&seen.has(id-1))join(at(0,y),at(-1,y))
        if(cx+1<m&&seen.has(id+1))join(at(w-1,y),at(w,y))
      }
      for(let x=0;x<w;x++){
        if(cy&&seen.has(id-m))join(at(x,0),at(x,-1))
        if(cy+1<m&&seen.has(id+m))join(at(x,h-1),at(x,h))
      }
      seen.add(id)
    }
    const main=find(labels[8*n+1]),mask=new Uint8Array(Math.ceil(n*n/8))
    assert.ok(main)
    let excluded=0
    for(let i=0;i<n*n;i++){
      const eligible=find(labels[i])===main
      assert.equal(eligible,oracle[i]===1)
      if(eligible)mask[i>>>3]|=1<<(i%8)
      else if(labels[i])excluded++
    }
    assert.equal(excluded,obs.isolated)
    for(const [,x,y] of p.sites)assert.equal(find(labels[y*n+x]),main)
    const row={seed,n,localComponents:parent.length-1,reachable:tail,excluded,
      bitsetBytes:mask.byteLength,maskHash:createHash('sha256').update(mask).digest('hex')}
    control??=row;assert.deepEqual(row,control)
  }
  result.push({...control,orders:3})
}
console.log(JSON.stringify(result,null,2))
