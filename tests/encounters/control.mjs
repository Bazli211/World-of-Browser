// Run from RC1 source with Node 24. One size per invocation. No game files are written.
// Usage: node /path/to/spacing.mjs 256 1 24 [attack|walk] [spire|quarry|hollow|alder] [idleWorldTicks]
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const mod=p=>import(pathToFileURL(resolve(p)))
const {prepareFrontier,signpost}=await mod('src/frontier.ts')
const {tick,player}=await mod('src/engine.ts')
const {ground,tile,clear}=await mod('src/regions.ts')
const size=Number(process.argv[2]||256),start=Number(process.argv[3]||1),count=Number(process.argv[4]||12)
const mode=process.argv[5]||'attack',destination=process.argv[6]||'spire'
assert(['attack','walk'].includes(mode)&&Number.isInteger(count)&&count>0)
const idle=Number(process.argv[7]||0)
assert(Number.isSafeInteger(idle)&&idle>=0)
const attack=mode==='attack'
const dist=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
function openLine(r,a,b){
 const n=dist(a,b)
 for(let i=1;i<=n;i++)if(!clear(r,{x:Math.round(a.x+(b.x-a.x)*i/n),y:Math.round(a.y+(b.y-a.y)*i/n)}))return false
 return true
}
for(let seed=start;seed<start+count;seed++){
 const d=prepareFrontier(seed,size,'Rowan',0,0)
 while(!d.stage.slice()){}
 const w=d.finish(),h=player(w),r=w.regions[1],sites=ground(r).sites
 const target=sites.find(s=>s.id==='wob.frontier:'+destination)
 assert(target)
 const habitats=sites.filter(s=>s.kind==='habitat')
 const initialHabitat=r.beasts.filter(b=>!b.spawn&&!b.boss&&habitats.some(s=>dist(b,s)<=2)).length
 for(let t=0;t<idle;t++)tick(w,{})
 const basinClockBeforeTravel=r.clock
 let entered=null,first=null,arrival=null,home=null,quiet=0,longest=0,end=null,samples=0,near=0
 let firstLine=null,longestLineGap=0,lineGap=0,lineTicks=0,episodes=0,lastLine=null,peak=0,road=0,closeHabitat=0
 let startKills=0,kills=0,firstFall=null
 for(let i=0;i<12000;i++){
   tick(w,!entered?{travel:r.id}:arrival?{travel:w.regions[0].id,attack}:{goal:target,attack})
   if(h.regionId!==r.id){if(entered){home=w.tick;break}continue}
   if(!entered){entered=w.tick;startKills=h.kills}
   samples++
   if(h.falls&&!firstFall)firstFall=w.tick
   const nearby=r.beasts.filter(b=>!b.spawn&&dist(h,b)<=6)
   if(nearby.length){near++;first??=w.tick;quiet=0}
   else if(++quiet>longest){longest=quiet;end=w.tick}
   const visible=nearby.filter(b=>!b.boss&&openLine(r,h,b))
   if(visible.length){
    firstLine??=w.tick
    if(lastLine===null||w.tick-lastLine>20)episodes++
    lastLine=w.tick;lineGap=0;lineTicks++;peak=Math.max(peak,visible.length)
   }else longestLineGap=Math.max(longestLineGap,++lineGap)
   road+=Number(':='.includes(tile(r,h)))
   closeHabitat+=Number(habitats.some(s=>dist(h,s)<=6))
   kills=h.kills-startKills
   signpost(r,h)
   if(h.x===target.x&&h.y===target.y)arrival??=w.tick
 }
 console.log(JSON.stringify({size,seed,entered,first,arrival,home,falls:h.falls,samples,near,longest,end,mode,destination,...(idle?{idle,basinClockBeforeTravel}:{}),initialHabitat,road,closeHabitat,firstLine,lineTicks,longestLineGap,episodes,peak,kills,firstFall}))
}
