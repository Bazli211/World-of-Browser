// Two independent Chrome processes. The game server steps only on demand.
// No client state or character position is injected by the browser driver.
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {Room} from '../../host/large/room.mjs'
import {serve} from '../../host/large/server.mjs'
import {decode} from '../../src/persistence/codec.ts'
import {chrome} from '../large/chrome.mjs'
import {road,target} from './fixture.mjs'

async function wait(check,label){
  for(let n=0;n<240;n++){
    if(await check())return
    await sleep(50)
  }
  throw Error('Timeout '+label)
}
async function tap(t,selector,p){
  const [x,y]=await t.evaluate(`(()=>{
    const el=document.querySelector(${JSON.stringify(selector)}),p=${JSON.stringify(p??null)},f=frameView
    el.scrollIntoView({block:'center',behavior:'instant'})
    const b=el.getBoundingClientRect()
    return [b.x+b.width*(p?(p.x-f.x+.5)/f.cols:.5),b.y+b.height*(p?(p.y-f.y+.5)/f.rows:.5)]
  })()`)
  if(t.phone){
    await t.invoke('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    await t.invoke('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }else for(const type of ['mousePressed','mouseReleased'])
    await t.invoke('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1})
}
async function session(room,browsers,test){
  const server=serve(room),tabs=[]
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const sync=async label=>{
    for(const [i,t] of tabs.entries()){
      await wait(()=>t.evaluate(`state?.tick===${room.w.tick}&&el('status').textContent==='Connected'`),label)
      const v=await t.evaluate(`[el('coord').textContent,el('walkStop').offsetHeight>0,el('walkWhy').textContent,el('status').textContent,el('time').textContent,document.body.scrollWidth<=innerWidth]`)
      const s=room.seats[i],h=room.w.heroes[s.id-1]
      assert.equal(v[0],'X '+h.x+'  Y '+h.y)
      assert(v[5])
      console.log('G25_BROWSER',JSON.stringify({label,seat:s.id,tick:room.w.tick,view:v,hp:h.hp,falls:h.falls,nav:s.nav}))
    }
  }
  try{
    for(const [i,s] of room.seats.entries()){
      const t=await browsers[i]('http://127.0.0.1:'+server.address().port+'/#'+s.token,{mobile:!!i})
      tabs.push(t)
      if(i){
        t.phone=true
        await t.invoke('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
      }
    }
    await sync('open')
    await test(tabs,sync)
  }finally{
    for(const t of tabs)await t.close()
    server.close();server.closeAllConnections()
  }
}
const step=(room,n)=>{
  const at=performance.now()
  while(n--)assert(room.step(at))
}
const root=await mkdtemp(join(tmpdir(),'wob-nav-'))
try{
  await chrome(join(root,'desktop'),pc=>chrome(join(root,'touch'),async phone=>{
    const browsers=[pc,phone]
    for(const [file,x,y,wide,at] of [['1006-before-413',43,93,true,575],['1007-385',78,94,false,449]]){
      const w=await decode(await readFile(join(process.argv[2],'small-'+file+'.wob.json'),'utf8'))
      const room=new Room(w,undefined,true),[s]=room.seats
      await session(room,browsers,async([t,guest],sync)=>{
        if(wide)for(let k=0;k<2;k++)await tap(t,'#zoom')
        await tap(t,'canvas',{x,y})
        await wait(()=>s.walk?.goal.x===x&&s.walk.goal.y===y,'map selection')
        step(room,at-w.tick)
        await sync('recorded '+file)
        assert(!w.heroes[0].falls&&await guest.evaluate("el('walkStop').hidden"))
        if(wide){
          assert.equal(s.nav.status,'arrived')
          assert.equal(s.nav.tick,at)
          return
        }
        assert.equal(s.nav.reason,'occupied')
        assert(await t.evaluate("el('walkStop').offsetHeight>0&&el('walkWhy').textContent.includes('creature')"))
        await t.invoke('Input.dispatchKeyEvent',{type:'keyDown',key:'d'})
        await wait(()=>s.held?.a.dx===1,'keyboard retreat')
        step(room,2)
        await t.invoke('Input.dispatchKeyEvent',{type:'keyUp',key:'d'})
        await sync('manual retreat')
        assert.equal(w.heroes[0].x,80)
        assert(await t.evaluate("el('walkStop').hidden"))
      })
    }
    // Equivalent fixture for simultaneous notices. Block after both clicks.
    const {room,r,heroes}=road()
    const [a,b]=room.seats
    for(const i of [0,1])r.beasts[i].y++
    await session(room,browsers,async(tabs,sync)=>{
      for(const [i,t] of tabs.entries())await tap(t,'canvas',target(i))
      await wait(()=>a.walk&&b.walk,'both clicks')
      for(const i of [0,1])r.beasts[i].y--
      step(room,25)
      await sync('both stopped')
      for(const t of tabs)assert(await t.evaluate("el('walkStop').offsetHeight>0 && !el('retry').disabled && el('retry').offsetHeight>=44"))
      await tap(tabs[0],'#dismiss')
      r.beasts[1].y++
      await tap(tabs[1],'#retry')
      await wait(()=>b.walk?.id===2,'touch retry')
      step(room,2)
      await sync('dismiss and retry')
      assert.equal(heroes[0].x,14)
      assert.equal(heroes[1].x,29)
      assert.equal(b.nav.status,'arrived')
      for(const t of tabs)assert(await t.evaluate("el('walkStop').hidden"))
      await tap(tabs[0],'#routes button:nth-child(2)')
      await wait(()=>a.walk?.id===2,'marked trail')
      assert(!a.held.a.prey)
      step(room,1)
      await sync('marked trail')
    })
  }))
}finally{await rm(root,{recursive:true,force:true})}
