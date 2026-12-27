// Unmodified client script in a simulated DOM. No network or browser is needed.
import {readFileSync as read} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const [version='g24',group='first']=process.argv.slice(2)
const root=version==='g23'?process.env.WOB_G23:'.'
const load=path=>import(pathToFileURL(resolve(root,path)))
const {Room,standardProtocol}=await load('host/large/room.mjs'),{entry}=await load('host/large/entry.mjs')
const e=Object.assign({},...await Promise.all(['regions','engine','persistence/codec','trails','camera'].map(s=>load('src/'+s+'.ts'))))
const js=entry(standardProtocol).split('<script>')[1].split('</script>')[0]
const stub=()=>({})
async function test(seed,stamp,x,y,zoom=0){
 const w=await e.decode(read('../out/saves/small-'+seed+'-'+([349,413].includes(stamp)?'before-':'')+stamp+'.wob.json','utf8'))
 const h=e.player(w),r=w.regions[1],room=new Room(w,undefined,true),goal={x,y}
 assert(e.open(r,goal)&&e.reachable(r,goal,h)&&!e.occupant(r,goal))
 let clock=w.tick*100,issued=0
 function seat(i){
  const controls={},pen=new Proxy({},{get:()=>stub})
  const canvas={getContext:()=>pen,getBoundingClientRect:()=>({left:0,top:0,width:canvas.width,height:canvas.height})}
  const doc={getElementById:id=>controls[id]??={replaceChildren:stub},querySelector:()=>canvas,querySelectorAll:()=>[],createElement:stub}
  const scheduled=[]
  let problem,resolveNext
  const next=()=>new Promise(res=>resolveNext=res)
  const ctx=vm.createContext({document:doc,window:{},innerWidth:1280,history:{replaceState:stub},location:{hash:'#local-fixture',pathname:'/'},sessionStorage:{getItem:stub,setItem:stub,removeItem:stub},performance:{now:()=>clock,getEntriesByType:()=>[]},AbortController,structuredClone,TextEncoder,TextDecoder,clearTimeout:stub,
   setTimeout:(f,t)=>{if(t!==3000){scheduled.push(f);resolveNext()}},
   fetch:async(_,options)=>{
    try{
      const data=JSON.parse(options.body)
      if(i===0&&data.input){assert.deepEqual(data.input.a,{goal});issued++}
      const reply=room.exchange(room.seats[i],data,clock)
      const body=JSON.stringify(reply)
      return {ok:true,text:async()=>body}
    }catch(err){problem=err;throw err}
   }})
  const ready=next()
  new vm.Script(js).runInContext(ctx)
  async function check(promise){
   await promise
   if(problem)throw problem
   assert.equal(controls.status.textContent,'Connected')
  }
  return {ready:check(ready),async poll(){const wait=next();scheduled.shift()();await check(wait)},click(){
    for(let k=0;k<zoom;k++)controls.zoom.onclick()
    const frame=vm.runInContext('frameView',ctx)
    const px=(x-frame.x+.5)*24,py=(y-frame.y+.5)*24
    assert(px>=0&&py>=0&&px<canvas.width&&py<canvas.height)
    canvas.onpointerdown({clientX:px,clientY:py})
    return [px,py,canvas.width,canvas.height]
  }}
 }
 const seats=[seat(0),seat(1)]
 await Promise.all(seats.map(s=>s.ready))
 const pointer=seats[0].click(),trace=[],watch=e.trailWatch(),prior=h.falls
 let notice=0,stop='timeout'
 for(let i=1;i<=330;i++){
   clock+=100
   for(const s of seats)await s.poll()
   assert(room.step(clock))
   const b=r.beasts.find(z=>z.id===(seed===1006?10:2))
   trace.push([w.tick,h.x,h.y,h.hp,b.x,b.y,b.spawn])
   if(h.falls!==prior){stop='fall';break}
   if(!e.dist(h,goal)){stop='arrived';break}
   if(!notice&&watch.observe(w,goal))notice=w.tick
 }
 assert.equal(issued,trace.length)
 console.log(JSON.stringify({version,seed,stamp,goal,zoom,pointer,issued,stop,notice,end:w.tick,trace}))
}
const targets=[[1007,385,78,94],[1007,385,79,94],[1006,413,46,94],[1006,413,46,93],[1006,413,46,95],[1007,349,79,94],[1007,349,79,93],[1007,349,79,95],[1006,413,43,94,2],[1006,413,43,93,2],[1006,413,43,95,2],[1006,413,48,94]]
for(const t of group==='first'?targets.slice(0,1):targets)await test(...t)
