// Use the four independent snapshots, including initially empty off-row goals.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {modules} from '../encounters/stops.mjs'
import {steer} from '../../src/steering.ts'

const e=await modules(),dir=process.argv[2]
let ready=0,arrived=0
for(const [seed,tick,x] of [[1006,413,46],[1006,413,43],[1007,349,79],[1007,385,79]]){
  const raw=readFileSync(dir+'/small-'+seed+'-'+(tick===385?'':'before-')+tick+'.wob.json','utf8')
  for(const dy of [0,-1,1,-2,2,-3,3]){
    const goal={x,y:94+dy},w=await e.decode(raw),h=e.player(w),r=e.region(w),watch=e.trailWatch()
    const why=!e.open(r,goal)?'wall':!e.reachable(r,goal,h)?'closed':e.occupant(r,goal)?'occupied':null
    if(why){
      console.log({seed,tick,goal,excluded:why})
      continue
    }
    const kills=h.kills
    let warning
    for(let t=0;t<330&&e.dist(h,goal);t++){
      const from={x:h.x,y:h.y}
      if(h.move<=w.tick+1){
        const motion=attack=>{
          const {dx,dy}=steer({...w,tick:w.tick+1},r,h,{goal,attack})
          return [dx,dy]
        }
        assert.deepEqual(motion(false),motion(true))
        ready++
      }
      e.tick(w,{goal},new Map([[4,{}]]))
      assert(e.dist(h,from)<=1)
      if(e.dist(h,goal)&&(warning=watch.observe(w,goal)))break
    }
    console.log(JSON.stringify({seed,tick,goal,end:w.tick,warning,kills,hkills:h.kills,falls:h.falls}))
    assert(!warning&&!h.falls&&h.kills===kills&&!e.dist(h,goal))
    arrived++
  }
}
assert.equal(arrived,26)
console.log({arrived,ready})

// Synthetic geometry controls, both directions on each kind of crossing.
// Instrument selection only. The actual router still chooses the detour.
const w=await e.decode(readFileSync(dir+'/small-1007-before-349.wob.json','utf8'))
const h=e.player(w),r=e.region(w),index=e.ground(r),router=index.router
const b=r.beasts[0],avoid=router.avoid
r.beasts=[b]
let calls=0
router.avoid=(...args)=>{calls++;return avoid(...args)}
for(const c of index.crossings)for(const d of [-1,1]){
  const lane=n=>({x:c.x+n*d,y:c.y})
  Object.assign(h,lane(-7),{move:0})
  Object.assign(b,lane(1),{spawn:0})
  const goal=lane(6),before=calls
  assert(e.open(r,h)&&e.open(r,goal))
  const a=steer(w,r,h,{goal})
  assert.equal(calls,before+1)
  assert.equal(Math.abs(a.dx)+Math.abs(a.dy),1)
  assert(!e.occupant(r,{x:h.x+a.dx,y:h.y+a.dy}))
  for(const input of [{goal:lane(-4)},{goal:lane(0)},{goal,dx:d},{goal,prey:b.id}]){
    assert.equal(steer(w,r,h,input),input)
  }
  b.spawn=99
  assert.deepEqual(steer(w,r,h,{goal}),{goal})
  Object.assign(b,{spawn:0,y:c.y+10})
  assert.deepEqual(steer(w,r,h,{goal}),{goal})
  assert.equal(calls,before+1)
}
console.log('Both approaches, same bank, direct visit, overrides, absent and unrelated beasts',calls)
