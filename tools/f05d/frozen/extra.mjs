// Read-only review probe. Invoke with Node 24 from the C2 repository root.
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const source=name=>import(pathToFileURL(resolve('src',name+'.ts')))
const {landscape}=await source('landscape')
const {prepareGround}=await source('ground')
const rows=[]
for(let seed=1;seed<=24;seed++){
 const p=landscape(seed),g=prepareGround(p,0,p.entry,p.sites,p.page,p.read)
 for(let k=0;k<2048;k++)g.slice()
 const site=key=>p.sites.find(s=>s.id.endsWith(':'+key))
 const north=site('bridge-0').y,center=site('bridge-1').y
 const y=Math.floor((north+center)/2),west=site('alder').x,east=site('hollow').x
 const start={x:west,y},goal={x:east,y}
 assert.ok(g.ready&&g.same(start,goal))
 const walk=(targets)=>{
   let pos=start,n=0,away=0
   for(const end of targets){
     const seen=new Set()
     while(pos.x!==end.x||pos.y!==end.y){
       const at=pos.x+pos.y*1000
       if(seen.has(at))return {status:'loop',n,pos}
       if(n>=5000)return {status:'budget',n,pos}
       seen.add(at)
       const next=g.step(pos,end)
       if(!next)return {status:'stopped',n,pos}
       assert.equal(Math.abs(next.x-pos.x)+Math.abs(next.y-pos.y),1)
       assert.ok(g.same(next))
       const dist=q=>Math.abs(goal.x-q.x)+Math.abs(goal.y-q.y)
       if(dist(next)>dist(pos))away++
       pos=next;n++
     }
   }
   return {status:'arrived',n,away,pos}
 }
 const checkpoints=[]
 let a=start
 for(const [x,b] of [[west,north],[east,north],[east,y]]){
   while(a.x!==x||a.y!==b){
     a={x:a.x+Math.sign(x-a.x)*Math.min(64,Math.abs(x-a.x)),y:a.y+Math.sign(b-a.y)*Math.min(64,Math.abs(b-a.y))}
     checkpoints.push(a)
   }
 }
 const direct=walk([goal]),guided=walk(checkpoints)
 assert.equal(guided.status,'arrived')
 assert.equal(guided.n,east-west+2*(y-north))
 // Count all integer locations within snapping range, including overlaps.
 const candidates=new Map()
 for(const s of p.sites){
  for(let j=-7;j<=7;j++)for(let i=-7;i<=7;i++){
    const d=i*i+j*j,x=s.x+i,y=s.y+j
    if(d>49||x<0||y<0||x>=1000||y>=1000)continue
    const k=y*1000+x
    if(!candidates.has(k))candidates.set(k,[])
    candidates.get(k).push([s.name,d])
  }
 }
 let ties=0,ambiguous=0,farther=0
 for(const options of candidates.values())if(options.length>1){
   ambiguous++
   const best=Math.min(...options.map(a=>a[1]))
   if(options.filter(a=>a[1]===best).length>1)ties++
   if(options[0][1]!==best)farther++
 }
 rows.push({seed,start,goal,north,center,direct,guided,ambiguous,ties,farther})
 console.error(seed,direct.status,direct.n,guided.n,farther)
}
console.log(JSON.stringify(rows,null,2))
