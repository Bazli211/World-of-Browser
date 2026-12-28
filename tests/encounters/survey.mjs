import {legacy as asOld,historical} from '../forge/compare.mjs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const probe=process.env.PLAIN?null:await import('./observe.mjs')
const mod=p=>import(pathToFileURL(resolve(process.env.ROOT||'.',p)))
const {prepareFrontier,signpost}=await mod('src/frontier.ts')
const {ground,clear,dist,species,gates}=await mod('src/regions.ts')
const {trailWatch}=await mod('src/trails.ts')
const {tick,player}=await mod('src/engine.ts')
const {sharedGame}=await mod('host/large/standard.mjs')
export const routes={
  default:{},other:{site:'hollow'},walk:{attack:false},late:{idle:3000},later:{idle:9000},
  small:{size:128},large:{size:1000},detour:{attack:false,via:['bridge-0','pass-0','hollow']},
  revisit:{repeat:true},...Object.fromEntries(['quarry','alder',...[0,1,2].flatMap(i=>['habitat-'+i,'bridge-'+i,'pass-'+i])].map(site=>[site,{site}]))
}
export function create(seed,size,policy,shared=false){
  const d=shared?null:prepareFrontier(seed,size,'Rowan',0,0,false,...(policy==='legacy'?['legacy']:[]))
  if(d)while(!d.stage.slice()){}
  const w=shared?sharedGame(seed,size,...(policy==='legacy'?['legacy']:[])):d.finish()
  assert.equal(ground(w.regions[1]).placement??'legacy',policy)
  return w
}
function line(r,a,b){
  const n=dist(a,b)
  for(let i=1;i<=n;i++)if(!clear(r,{x:Math.round(a.x+(b.x-a.x)*i/n),y:Math.round(a.y+(b.y-a.y)*i/n)}))return false
  return true
}
function segment(){
  let first=null,blank=0,gap=0,n=0,peak=0,streak=0,max=0
  const episodes=[]
  return {add(t,k){
    n++
    if(!k){gap=Math.max(gap,++blank);streak=0;return}
    if(first===null||blank>=20)episodes.push(t)
    first??=t;peak=Math.max(peak,k);blank=0;max=Math.max(max,++streak)
  },read:()=>({n,first,gap,peak,longestContact:max,episodes})}
}
const hash=()=>createHash('sha256')
export function journey(seed,route,policy='legacy'){
  const {size=256,site='spire',attack=true,idle=0,via=[],repeat}=routes[route]
  const w=create(seed,size,policy),r=w.regions[1],h=player(w)
  const sites=ground(r).sites,find=id=>sites.find(s=>s.id==='wob.frontier:'+id)
  const gate=gates(w.regions,r.id).find(g=>g.to===w.regions[0].id)
  const goal=find(site)
  for(let i=0;i<idle;i++)tick(w)
  function trip(){
    const watch=trailWatch()
    let pause
    let entered=null,arrival=null,home=null,firstNear=null,firstFall=null,peakChase=0
    const full=segment(),out=segment(),back=segment(),near=segment(),start=w.tick,clock=r.clock
    const actors={},slots=new Set(),kinds=new Set(),lives=new Set(),fx=hash(),checkpoints=[]
    const targets=[...via.map(find),goal],generation=r.beasts.map(()=>1),aggro=new Map()
    const hp=h.falls,events=[],seen=[]
    probe?.listen(({tick},region,type,a,b,n=0,gold=0,ore=0)=>{
      if(region.id!==r.id)return
      const id=a?.id??0
      const row=actors[id]??={name:a?.name,kills:0,xp:0,gold:0,ore:0,damage:0,shots:0,mastery:0,wounds:0,refused:0}
      if(type==='aggro'){
        if(id===h.id){
          const prev=aggro.get(b.id),len=prev?.tick===tick-1?prev.len+1:1
          aggro.set(b.id,{tick,len});peakChase=Math.max(peakChase,len)
        }
        return
      }
      if(type==='kill'){row.kills++;row.xp+=n;row.gold+=gold;row.ore+=ore;generation[b.id]++}
      if(type==='shot')row.shots++
      if(type==='damage')row.damage+=n
      if(type==='wound')row.wounds+=n
      if(type==='impact')row.mastery++
      if(type==='refusal')row.refused++
      if(id===h.id)events.push([tick,type,b.id,n])
    })
    for(let i=0;i<12000;i++){
      const atGate=!dist(h,gate)
      const input=!entered?{travel:r.id}:arrival?{travel:gate.to,attack}:{goal:targets[0],attack}
      const effects=tick(w,input)
      fx.update(JSON.stringify(effects))
      if(h.regionId!==r.id){
        if(!entered)continue
        if(atGate&&h.regionId===gate.to&&!dist(h,gate.arrival))home=w.tick
        break
      }
      if(!entered){entered=w.tick;assert.equal(dist(h,gate),0)}
      if(h.falls>hp)firstFall??=w.tick
      const close=r.beasts.filter(b=>!b.spawn&&dist(h,b)<=6)
      const visible=close.filter(b=>!b.boss&&line(r,h,b))
      if(close.length)firstNear??=w.tick
      for(const b of visible){
        slots.add(b.id);lives.add(b.id+'/'+generation[b.id]);kinds.add(species(r,b.kind).id)
      }
      full.add(w.tick,visible.length);near.add(w.tick,close.length);(arrival?back:out).add(w.tick,visible.length)
      signpost(r,h)
      if(!arrival&&!dist(h,targets[0])){
        const s=targets.shift()
        assert(h.notes.visited.includes(s.id))
        checkpoints.push([s.id,w.tick])
        if(!targets.length)arrival=w.tick
        watch.reset()
      }else if(input.travel!==r.id){
        // A dialog clears the live command. Stop both engines at the first
        // warning. A separate replay may issue a new command after import.
        const issue=watch.observe(w,input.goal,input.travel)
        if(issue){
          pause={tick:w.tick,x:h.x,y:h.y,issue}
          break
        }
      }
      if(h.trip?.reason)seen.push([w.tick,h.trip.reason])
    }
    probe?.listen(null)
    const complete=!!(arrival&&home),all=full.read()
    return {seed,route,policy,size,site,start,pause,clock,endClock:r.clock,entered,arrival,home,complete,falls:h.falls-hp,firstFall,
      firstNear,near:near.read(),full:all,out:out.read(),back:back.read(),gap:complete?all.gap:12000,
      checkpoints,peakChase,ids:[...slots],species:[...kinds],lives:[...lives],actors,events,retreats:seen,
      digest:hash().update(JSON.stringify(asOld(w))).digest('hex'),fx:fx.digest('hex'),rng:r.rng}
  }
  if(repeat){
    const first=trip()
    if(!first.complete)return {...first,leg:1}
  }
  return trip()
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [, ,rules='legacy',group='default',ids='1,2,7,24']=process.argv
  for(const seed of ids.split(',').map(Number))for(const name of group.split(','))
    for(const policy of rules.split(','))console.log(JSON.stringify(journey(seed,name,policy)))
}
