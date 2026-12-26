import test from 'node:test'
import assert from 'node:assert/strict'
import {modules,follow,fresh,saved} from './stops.mjs'
import {closeCrossings} from '../../src/generated.ts'
const e=await modules()

test('The traveller can evade the pursuing beast without attacking',()=>{
  const result=follow(e,fresh(e,17,256),'spire',false)
  assert(result.reached&&result.home&&!result.falls&&!result.kills&&!result.warning)
})

test('Closed and reopened detours, manual override, no path through a sealed river',async()=>{
  const w=await e.decode(saved('return-803')),r=w.regions[1],h=e.player(w)
  const west={travel:w.regions[0].id,attack:true}
  const bridges=e.ground(r).sites.filter(s=>s.kind==='bridge')
  closeCrossings(w,r,bridges.map(s=>s.id))
  const before=[h.x,h.y]
  for(let i=0;i<25;i++)e.tick(w,west)
  assert.deepEqual([h.x,h.y],before)
  assert.match(e.trailWatch().observe(w,undefined,west.travel),/closed/)
  closeCrossings(w,r,[bridges[0].id])
  for(let i=0;i<50;i++)e.tick(w,west)
  assert.notDeepEqual([h.x,h.y],before)
  closeCrossings(w,r,[])
  const p=e.neighbours(r,h).find(q=>!e.occupant(r,q))
  const manual={dx:p.x-h.x,dy:p.y-h.y}
  e.tick(w,manual);e.tick(w,manual)
  assert.equal(e.dist(h,p),0)
  for(let i=0;i<8;i++)e.tick(w)
  assert.equal(e.dist(h,p),0)
  assert(follow(e,w,'hollow',true).home)
})

test('A blocked sign is approachable but cannot be entered until the blocker clears',()=>{
  const w=fresh(e,21,256),h=e.player(w),r=w.regions[1]
  while(w.tick<11)e.tick(w,{travel:r.id})
  const goal={x:h.x+4,y:h.y},b=r.beasts[0]
  Object.assign(b,goal,{move:200,strike:200})
  const watch=e.trailWatch()
  let warning
  for(let i=0;i<40;i++){
    e.tick(w,{goal})
    assert(e.dist(h,b)>0)
    warning=watch.observe(w,goal)
  }
  assert.equal(e.dist(h,b),1)
  assert.match(warning,/creature/)
  b.x++
  e.tick(w,{goal})
  assert.equal(e.dist(h,goal),0)
})

test('Both human seats take ordinary routes across the river and back',async()=>{
  const d=e.prepareFrontier(207,256,'Rowan',0,0,true)
  while(!d.stage.slice()){}
  let w=d.finish()
  const done=[false,false],reached=[false,false]
  for(let i=0;i<2400&&!done.every(Boolean);i++){
    const r=w.regions[1],goal=e.ground(r).sites.find(s=>s.name==='High Hollow')
    const commands=[0,3].map((j,k)=>{
      const h=w.heroes[j]
      if(h.regionId!==r.id){
        if(reached[k]){done[k]=true;return {}}
        return {travel:r.id}
      }
      if(!e.dist(h,goal))reached[k]=true
      return reached[k]?{travel:w.regions[0].id,attack:true}:{goal,attack:true}
    })
    e.tick(w,commands[0],new Map([[4,commands[1]]]))
    if(i===699)w=await e.decode(await e.encode(w))
  }
  assert(done.every(Boolean))
  assert(!w.heroes[0].falls&&!w.heroes[3].falls)
})

test('A blocked seam on a peaceful North Bridge detour does not become a saved roadblock',async()=>{
  const w=fresh(e,122,256),r=w.regions[1],h=e.player(w),index=e.ground(r),watch=e.trailWatch()
  const names=['bridge-0','pass-0','hollow','spire']
  const targets=names.map(name=>index.sites.find(s=>s.id.endsWith(':'+name)))
  const revision=index.router.revision
  let entered=false,returned=false,close=0,copy
  while(w.tick<4000){
    const cmd=!entered?{travel:r.id}:targets.length?{goal:targets[0]}:{travel:w.regions[0].id}
    const fx=e.tick(w,cmd)
    if(copy)assert.deepEqual(e.tick(copy,cmd),fx)
    if(h.regionId!==r.id){
      if(entered){returned=true;break}
      continue
    }
    entered=true
    if(e.live(r,h,2).length){
      close++
      if(!copy)copy=await e.decode(await e.encode(w))
    }
    if(cmd.goal&&!e.dist(h,cmd.goal)){targets.shift();watch.reset()}
    else assert(!watch.observe(w,cmd.goal,cmd.travel))
  }
  assert(returned&&close&&!targets.length&&!h.kills&&!h.falls)
  assert.equal(index.router.revision,revision)
  assert.equal(r.roadblocks,undefined)
  assert.equal(await e.encode(w),await e.encode(copy))
})

for(const [seed,via] of [[404,[]],[407,['bridge-0','pass-0','hollow']]]){
  test('A moving beast near a pass cannot reverse a peaceful return repeatedly, seed '+seed,()=>{
    const w=fresh(e,seed,256),r=w.regions[1],h=e.player(w),watch=e.trailWatch()
    const sites=e.ground(r).sites
    const goals=[...via,'spire'].map(key=>sites.find(s=>s.id.endsWith(':'+key)))
    let entered=false,home=false
    while(w.tick<4000){
      const input=!entered?{travel:r.id}:goals.length?{goal:goals[0]}:{travel:w.regions[0].id}
      e.tick(w,input)
      if(h.regionId!==r.id){
        if(entered){home=true;break}
        continue
      }
      entered=true
      e.signpost(r,h)
      if(goals.length&&!e.dist(h,goals[0])){goals.shift();watch.reset()}
      else assert.equal(watch.observe(w,input.goal,input.travel),undefined,'unexpected pause at '+w.tick)
    }
    assert(home&&!goals.length&&!h.falls&&!h.kills)
  })
}
