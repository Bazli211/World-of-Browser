// Longer evidence run. No changes to the engine or to character statistics.
import {create} from './survey.mjs'
import {listen} from './observe.mjs'
import {ground,dist,camp} from '../../src/regions.ts'
const {player,tick}=await import('../../src/engine.ts')
const {prepareFrontier,signpost}=await import('../../src/frontier.ts')
const {trailWatch}=await import('../../src/trails.ts')
import assert from 'node:assert/strict'

function measure(w,policy,kind){
  const r=w.regions[1],h=player(w),sites=ground(r).sites
  const find=id=>sites.find(s=>s.id==='wob.frontier:'+id)
  const point=find(kind),targets=[find('bridge-0'),find('pass-0')]
  while(h.regionId!==r.id&&w.tick<100)tick(w,{travel:r.id})
  assert.equal(h.regionId,r.id)
  if(point)while(dist(h,point)&&w.tick<1000)tick(w,{goal:point})
  if(point)assert(!dist(h,point))
  let laps=0,falls=h.falls,hitSteps=0
  const before=h.kills
  const actors={}
  listen((world,place,type,a,b,n,gold,ore)=>{
    if(!a||place.id!==r.id)return
    const row=actors[a.id]??={name:a.name,kills:0,xp:0,gold:0,ore:0,mastery:0,wounds:0}
    if(type==='kill'){row.kills++;row.xp+=n;row.gold+=gold;row.ore+=ore}
    if(type==='impact')row.mastery++
    if(type==='wound')row.wounds+=n
  })
  for(let i=0;i<6000;i++){
    const goal=kind==='loop'||kind==='visible'?targets[laps%2]:point
    const args={attack:true,goal}
    if(kind==='hunt'||kind==='visible'){
      const prey=r.beasts.filter(b=>!b.spawn&&(kind==='hunt'||dist(h,b)<=6)).sort((a,b)=>dist(h,a)-dist(h,b))[0]
      if(prey)args.prey=prey.id
    }
    tick(w,args)
    if(point)assert(!dist(h,point))
    if((kind==='loop'||kind==='visible')&&!dist(h,goal))laps++
    if(r.beasts.some(b=>!b.spawn&&dist(h,b)<=6))hitSteps++
  }
  listen(null)
  assert.equal(actors[h.id]?.kills??0,h.kills-before)
  return {seed:w.seed,kind,policy,falls:h.falls-falls,laps,near:hitSteps,actors}
}
function seats(seed,policy,race,affinity,guest){
  const d=prepareFrontier(seed,256,'Rowan',race,affinity,true,policy)
  while(!d.stage.slice()){}
  const w=d.finish(),r=w.regions[1],h=w.heroes[guest?3:0],goal=ground(r).sites.find(s=>s.name==='Sun Spire')
  // Mirror the normal starting profile for the guest in this test fixture.
  // The public demo always creates Mira as Human Water.
  if(guest)Object.assign(h,{race,affinity,faction:race,homeCamp:race,face:race?-1:1,...camp(w.regions[0],race)})
  const watch=trailWatch()
  let arrival=0,home=0,entered=0,near=0,pause=0
  while(!home&&w.tick<12000){
    const input=!entered?{travel:r.id}:!arrival?{goal,attack:true}:{travel:w.regions[0].id,attack:true}
    tick(w,guest?{}:input,new Map([[4,guest?input:{}]]))
    if(h.regionId===r.id){
      entered||=w.tick
      if(!guest&&watch.observe(w,input.goal,input.travel))pause++
      signpost(r,h,guest)
      if(!dist(h,goal))arrival||=w.tick
      if(r.beasts.some(b=>!b.spawn&&dist(h,b)<=6))near++
    }else if(arrival)home=w.tick
  }
  return {policy,seed,race,affinity,guest,entered,arrival,home,near,pause,kills:h.kills,level:h.level,xp:h.xp,falls:h.falls}
}
const [, ,mode='seats',seed='1']=process.argv
for(const policy of ['legacy','encounters']){
  if(mode==='seats'){
    for(const race of [0,1])for(let i=0;i<4;i++)for(const guest of [false,true])
      console.log(JSON.stringify(seats(+seed,policy,race,i,guest)))
  }else if(mode==='patrol'){
    for(const kind of ['loop','visible','hunt'])
      console.log(JSON.stringify(measure(create(+seed,256,policy),policy,kind)))
  }else for(const kind of mode==='visible'?['visible']:['vale-gate','ash-camp','elm-camp','loop','hunt'])
    console.log(JSON.stringify(measure(create(+seed,256,policy),policy,kind)))
}
