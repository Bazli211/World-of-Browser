// This is a diagnostic of the existing short-range planner, not an F05-C2 gate.
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const src=name=>import(pathToFileURL(resolve('src',name+'.ts')))
const {landscape}=await src('landscape')
const {prepareGround}=await src('ground')
const out=[]
for(const seed of [21,20261224,4294967294]){
 const p=landscape(seed),g=prepareGround(p,0,p.entry,p.sites,p.page,p.read)
 while(!g.slice()){}
 const site=id=>p.sites.find(s=>s.id.endsWith(':'+id))
 const west=site('alder').x,east=site('hollow').x,north=site('bridge-0').y,center=site('bridge-1').y
 const y=Math.floor((north+center)/2)
 const start={x:west,y},goal={x:east,y}
 assert.ok(g.same(start,goal))
 const visited=new Set(),trace=[]
 let current=start,reason=''
 while(current.x!==goal.x||current.y!==goal.y){
   const k=current.x+current.y*1000
   if(visited.has(k)){reason='loop';break}
   visited.add(k);trace.push([current.x,current.y])
   const next=g.step(current,goal)
   if(!next){reason='no step';break}
   current=next
 }
 // Feed the very same stepper local checkpoints, via the northern road.
 let pos=start,steps=0,waypoints=0
 for(const [x,y] of [[west,north],[east,north],[east,start.y]]){
  while(pos.x!==x||pos.y!==y){
   const aim={x:pos.x+Math.sign(x-pos.x)*Math.min(64,Math.abs(x-pos.x)),
              y:pos.y+Math.sign(y-pos.y)*Math.min(64,Math.abs(y-pos.y))}
   waypoints++
   while(aim.x!==pos.x||aim.y!==pos.y){
    pos=g.step(pos,aim)
    assert.ok(pos&&steps++<3000)
   }
  }
 }
 assert.deepEqual(pos,goal)
 out.push({seed,trace,start,goal,north,center,direct:{...current,reason:reason||'arrived',calls:visited.size},viaNorth:{waypoints,steps,arrived:true}})
}
console.log(JSON.stringify(out,null,2))
