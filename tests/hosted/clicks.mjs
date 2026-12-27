// Drive the shipped client, including its polling loop and both player views.
// Only the DOM and HTTP delivery are simulated here. See browser.mjs for Chrome.
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {Room} from '../../host/large/room.mjs'
import {openVault} from '../../host/large/vault.mjs'
import {modules} from '../encounters/stops.mjs'
import {digest} from '../encounters/small.mjs'
import {page} from '../large/input-page.mjs'
import {neutral} from './fixture.mjs'

const e=await modules()
const folder=process.argv[2]
const targets=[[1007,385,78,94,0,449],[1007,385,79,94],[1006,413,48,94,0,589]]
for(const [seed,tick,x,z] of [[1006,413,46,0],[1006,413,43,2],[1007,349,79,0]]){
  for(const y of [94,93,95])targets.push([seed,tick,x,y,z])
}
async function drive(room,mode,seed,stamp,x,y,zoom=0,deadline=0){
  const w=room.w,h=e.player(w),r=e.region(w),goal={x,y},seats=[page(room,0),page(room,1)]
  const kills=h.kills,falls=h.falls,xp=h.xp,gold=h.gold
  const [ui]=seats,[s,partner]=room.seats
  await Promise.all(seats.map(c=>c.start()))
  let clicks=0,firstRetreat,stop,notice=0
  function click(){
    assert(!e.occupant(r,goal))
    const f=ui.read('frameView')
    ui.el('canvas').onpointerdown({clientX:700*(x-f.x+.5)/f.cols,clientY:420*(y-f.y+.5)/f.rows})
    clicks++
  }
  const trace=[],watch=e.trailWatch()
  async function step(kind){
    const [a,b]=await Promise.all(seats.map(c=>c.poll()))
    assert.deepEqual(b.input.a,neutral)
    const before={x:h.x,y:h.y}
    const {n,ctx,walk,a:motion}=a.input
    if(kind==='walk')assert.deepEqual(motion,{goal})
    if(kind==='idle')assert.deepEqual(motion,neutral)
    const accepted=s.held?.a??null
    assert(room.step(w.tick*100))
    const other=w.heroes[3]
    assert(!partner.nav&&!partner.ack&&!s.ack)
    assert(!motion.attack&&motion.prey===undefined&&!a.order&&!b.order)
    assert.equal(h.falls,falls)
    assert.equal(h.kills,kills)
    assert(Math.abs(before.x-h.x)+Math.abs(before.y-h.y)<=1)
    trace.push([w.tick,ctx,walk??null,n,h.x,h.y,h.hp,!!e.occupant(r,goal),accepted,s.nav?.reason??null,
      h.falls-falls,h.kills-kills,h.xp-xp,h.gold-gold,b.input.n,other.x,other.y,other.hp])
    assert(!s.walk||s.walk.recent.length<=16)
    return e.dist(before,h)
  }
  for(let i=0;i<zoom;i++)ui.el('zoom').onclick()
  click()
  for(let t=0;t<330;t++){
    await step('walk')
    if(!e.dist(h,goal)){
      assert.equal(s.nav.status,'arrived')
      stop='arrived'
      break
    }
    const warning=watch.observe(w,goal)
    if(!warning){assert(!s.nav);continue}
    assert.match(warning,/creature/)
    assert.equal(w.tick,deadline)
    assert.equal(s.nav.reason,'occupied')
    assert(!s.held)
    stop='occupied'
    break
  }
  const end=w.tick
  assert.equal(stop,deadline?'occupied':'arrived')
  await Promise.all(seats.map(c=>c.poll()))
  assert(!s.held)
  assert.equal(ui.el('status').textContent,'Connected')
  assert.notEqual(seats[1].el('walkStop').hidden,false)
  if(deadline){
    assert.equal(ui.el('walkStop').hidden,false)
    assert.match(ui.el('walkWhy').textContent,/creature/)
    notice=ui.read('state.tick')
    assert.equal(notice,deadline)
    if(mode==='retreat'){
      const key=seed===1006?'w':'d'
      ui.key(key)
      for(let j=0;j<(seed===1006?4:34);j++){
        if(await step('manual'))firstRetreat??=w.tick
      }
      ui.env.window.onkeyup({key})
      assert(firstRetreat<=notice+2)
      await Promise.all(seats.map(c=>c.poll()))
      if(seed===1007){ui.el('zoom').onclick();ui.el('zoom').onclick()}
      click()
      for(let t=0;t<330&&e.dist(h,goal);t++)await step('walk')
      assert.equal(e.dist(h,goal),0)
      assert.equal(s.nav.status,'arrived')
    }else{
      for(let j=0;j<30;j++)assert.equal(await step('idle'),0)
      assert.equal(s.nav.tick,notice)
    }
  }else assert.notEqual(ui.el('walkStop').hidden,false)
  return {mode,seed,stamp,seat:s.id,goal,zoom,clicks,requests:ui.requests.length,stop,end,notice,
    firstRetreat,final:w.tick,hp:h.hp,falls:h.falls-falls,kills:h.kills-kills,attacks:0,
    xp:h.xp-xp,gold:h.gold-gold,save:digest(await e.encode(w)),trace}
}

for(const args of targets){
  const [seed,tick]=args
  const restore=join(folder,'small-'+seed+'-'+([349,413].includes(tick)?'before-':'')+tick+'.wob.json')
  const fresh=()=>e.decode(readFileSync(restore,'utf8'))
  const first=await drive(new Room(await fresh(),undefined,true),'fresh',...args)
  console.log(JSON.stringify(first))
  if(first.notice)console.log(JSON.stringify(await drive(new Room(await fresh(),undefined,true),'retreat',...args)))
  const dir=mkdtempSync(join(tmpdir(),'wob-walk-'))
  try{
    const imported=await openVault(dir,{standard:true,restore,approve:async()=>true})
    await imported.close(false)
    const resumed=await openVault(dir,{standard:true})
    const again=await drive(resumed.room,'disk',...args)
    await resumed.close(false)
    assert.deepEqual(again,{...first,mode:'disk'})
    console.log(JSON.stringify(again))
  }finally{rmSync(dir,{recursive:true,force:true})}
}
