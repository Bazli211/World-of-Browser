// Offline negative controls for the original B.1 benchmark. Run from the B.1 root.
// Does not write files. This diagnostic deliberately uses a full-grid test oracle.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const root=f=>pathToFileURL(resolve(f)).href
for(const [file,digest] of [
  ['src/engine.ts','160d69331f11ed286c7548c53fbf12f49d1f700649c744945d9431b4f6b5887d'],
  ['src/regions.ts','bc97b9953c738902c120ade2a23c4643489137f10cc974cda1759ab0b2d14825'],
  ['tools/f05c/region.mjs','fe9e1b8998b192dfbd0cfa0d7241b2dca608c915e5e3604471b217d13e19b1cf']
])assert.equal(createHash('sha256').update(readFileSync(file,'utf8').replaceAll('\r\n','\n')).digest('hex'),digest)
const {createWorld,tick}=await import(root('src/engine.ts'))
const {reader,open,neighbours}=await import(root('src/regions.ts'))
const {plan,backing}=await import(root('tools/f05c/region.mjs'))
const observations=JSON.parse(readFileSync(new URL('./baseline.json',import.meta.url)))
const cells=[],report={cells,push:[]}
for(const obs of observations.filter(o=>o.n===1000)){
  const {seed,n}=obs,p=plan(seed,n)
  const grid={...p,[reader]:backing(p,32).read}
  const allowed=new Uint8Array(n*n),seen=new Uint8Array(n*n)
  const queue=new Uint32Array(n*n)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)allowed[y*n+x]=+open(grid,{x,y})
  let head=0,tail=0
  function add(i){
    if(allowed[i]&&!seen[i]){seen[i]=1;queue[tail++]=i}
  }
  add(8*n+1)
  while(head<tail){
    const i=queue[head++],x=i%n
    if(x>0)add(i-1)
    if(x<n-1)add(i+1)
    if(i>=n)add(i-n)
    if(i<n*(n-1))add(i+n)
  }
  assert.equal(tail,obs.reachable)
  let isolated=0,withOpenNeighbour=0
  for(let i=0;i<n*n;i++)if(allowed[i]&&!seen[i]){
    isolated++
    if(neighbours(grid,{x:i%n,y:Math.floor(i/n)}).length)withOpenNeighbour++
  }
  assert.equal(isolated,obs.isolated)
  const cases=obs.forcedRespawns.examples.map(({x,y,tick,id})=>{
    assert.equal(seen[y*n+x],0)
    return {x,y,tick,id,openNeighbours:neighbours(grid,{x,y}).length}
  })
  cells.push({seed,isolated,withOpenNeighbour,cases})
  if(seed!==21)continue
  for(const limit of [1,2,32]){
    const w=createWorld(seed,'Ira',0,3),r=w.regions[0]
    for(const h of w.heroes.slice(1))h.mode='dormant'
    const h=w.heroes[0],b=r.beasts[15]
    Object.assign(r,{width:n,height:n,terrain:[]})
    Object.defineProperty(r,reader,{value:backing(p,limit).read})
    Object.assign(h,{x:58,y:47})
    for(const a of r.beasts)if(a!==b)Object.assign(a,{hp:0,spawn:100})
    Object.assign(b,{x:59,y:46,spawn:0,move:50,strike:50})
    const xy=()=>[b.x,b.y]
    const before={at:xy(),hp:b.hp}
    assert.ok(seen[h.y*n+h.x]&&seen[b.y*n+b.x])
    const first=tick(w,{attack:true})
    assert.deepEqual(xy(),[60,45])
    assert.equal(seen[b.y*n+b.x],0)
    assert.equal(neighbours(r,b).length,0)
    assert.equal(first.filter(f=>f.kind==='hit').length,1)
    assert.ok(b.hp>0)
    const firstHit={tick:w.tick,at:xy(),hp:b.hp}
    // Wait for natural cooldown. No goal, pathfinding or injected damage.
    while(w.tick+1<h.cooldown)tick(w)
    const second=[...tick(w,{attack:true}),...tick(w)]
    assert.equal(second.filter(f=>f.kind==='hit').length,1)
    assert.deepEqual(xy(),[61,44])
    assert.ok(seen[b.y*n+b.x])
    report.push.push({limit,before,firstHit,secondHit:{tick:w.tick,at:xy(),hp:b.hp}})
  }
}
console.log(JSON.stringify(report,null,2))
