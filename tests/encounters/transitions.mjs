// The reviewed gate keeps the original order, input timing and results schema.
// Use --control with the pinned engine to verify the negative observations.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {fresh,modules} from './stops.mjs'

export const sample=name=>readFileSync(new URL('Rowan-301-'+name+'.wob.json',import.meta.url),'utf8')
export function buttons(e,seed,mode){
  let state=seed,held=false,left=0,returning=false
  return (w,h,r,arrival)=>{
    if(mode==='tap6')return (w.tick-11)%6===0
    if(typeof mode==='number')return Math.floor((w.tick-11)/mode)%2===0
    if(mode==='near')return r.beasts.some(b=>!b.spawn&&e.dist(h,b)<=6)
    // The independent 51-case gate restarts its on/off phase at the sign.
    // Retain the jitter generator's position. The separate numeric schedules
    // above run continuously from the Basin entry, including across the turn.
    if(arrival&&!returning){
      returning=true
      left=0
      held=false
    }
    if(!left){
      held=!held
      state=(Math.imul(1664525,state)+1013904223)>>>0
      left=mode==='jitter'?8+state%5:10
    }
    left--
    return mode==='return'&&!arrival||held
  }
}
export async function run(e,seed,mode){
  const w=mode==='import'?await e.decode(sample('east-11')):fresh(e,seed,256)
  const h=e.player(w),r=w.regions[1],watch=e.trailWatch()
  while(w.tick<100&&h.regionId!==r.id)e.tick(w,{travel:r.id})
  assert.equal(w.tick,11)
  assert.equal(h.regionId,r.id)
  const goal=e.ground(r).sites.find(p=>p.name==='Sun Spire')
  assert(goal)
  const press=buttons(e,seed,mode)
  let arrival=0,home=0,alert=null
  while(w.tick<12000){
    const attack=press(w,h,r,arrival)
    const cmd=arrival?{travel:w.regions[0].id,attack}:{goal,attack}
    e.tick(w,cmd)
    if(h.regionId!==r.id){
      assert.equal(h.regionId,w.regions[0].id)
      home=w.tick
      break
    }
    e.signpost(r,h)
    if(!arrival&&!e.dist(h,goal)){arrival=w.tick;watch.reset();continue}
    const issue=watch.observe(w,cmd.goal,cmd.travel)
    if(issue){
      if(seed===301&&mode==='import'&&w.tick===65)assert.equal(await e.encode(w),sample('paused-65'))
      alert={tick:w.tick,x:h.x,y:h.y,issue}
      break
    }
  }
  return {seed,mode,arrival,home,alert,falls:h.falls,ok:Boolean(arrival&&home&&!alert&&!h.falls)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const control=process.argv[2]==='--control'
  if(control)assert(process.env.WOB_G21,'Provide the df12931 checkout')
  const e=await modules(control?process.env.WOB_G21:'.')
  const rows=[]
  if(process.argv[2]==='--mixed'){
    for(const mode of [10,'near','tap6',5,20])
      for(let seed=301;seed<=324;seed++)rows.push(await run(e,seed,mode))
    assert.equal(rows.length,120)
  }else{
    assert(!process.argv[2]||control)
    rows.push(await run(e,301,'import'))
    for(const seed of [321,324])rows.push(await run(e,seed,'near'))
    for(const mode of ['return','jitter'])for(let seed=301;seed<=324;seed++)rows.push(await run(e,seed,mode))
    assert.equal(rows.length,51)
  }
  const raw=rows.map(row=>JSON.stringify(row)+'\n').join('')
  process.stdout.write(raw)
  if(control){
    assert(rows.every(r=>!r.ok&&r.alert))
    assert.equal(createHash('sha256').update(raw).digest('hex'),'e26dc2a81ac0caa7fd16169abb1641655a8c1ca62b6026528b649d319ab55d49')
  }else assert(rows.every(r=>r.ok),'A walk paused, fell or failed to return')
}
