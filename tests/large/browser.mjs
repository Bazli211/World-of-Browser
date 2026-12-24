// Two isolated Chrome processes, real HTTP and real browser inputs. Drive
// fixed ticks between polls so network scheduling cannot change the control.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setTimeout as sleep} from 'node:timers/promises'
import {chrome} from './chrome.mjs'
import {openVault} from '../../host/large/vault.mjs'
import {frontier} from '../../host/large/world.mjs'
import {serve} from '../../host/large/server.mjs'
import {compare,direct} from './oracle.mjs'
import {encode} from '../../src/persistence/codec.ts'
import {editSurface} from '../../src/persistence/surface.ts'

const dir=mkdtempSync(join(tmpdir(),'frontier-')),path=join(dir,'room')
let vault,server,room,origin,rows=[]
async function launch(){
  vault=await openVault(path)
  room=vault.room
  server=serve(room)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  origin='http://127.0.0.1:'+server.address().port
}
async function stop(){
  server.close()
  server.closeAllConnections()
  await vault.close(false)
}
async function until(check,label){
  const limit=Date.now()+9000
  do{
    if(await check())return
    await sleep(35)
  }while(Date.now()<limit)
  throw Error('Timeout '+label+' tick '+room.w.tick+' · '+JSON.stringify(room.seats.map(s=>[s.gen,s.ack,s.ctx,s.held?.a,s.head?.cmd])))
}
const link=i=>origin+'/#'+room.seats[i].token
const status=tab=>tab.evaluate("document.querySelector('#status')?.textContent")
async function ready(tab,id,tick=room.w.tick){
  await until(async()=>await status(tab)==='Connected'&&await tab.evaluate('state?.tick==='+tick+'&&state?.view.self.id==='+id),'connected '+id)
  const info=await tab.evaluate("({hero:el('hero').textContent,place:el('name').textContent,coords:el('coord').textContent,clock:el('time').textContent,stats:el('stats').textContent,flash:el('note').textContent,rev:state.rev,pages:Object.keys(state.view.pages).length,clean:!location.hash&&!location.search,overflow:document.documentElement.scrollWidth>innerWidth+1})")
  assert(info.clean&&!info.overflow&&info.pages<=9)
  const h=room.w.heroes[id-1]
  assert(info.hero.startsWith(h.name))
  rows.push(info)
  return info
}
async function shot(tab,label){
  const {width,height}=await tab.evaluate('({width:innerWidth,height:innerHeight})')
  const {data}=await tab.invoke('Page.captureScreenshot',{format:'jpeg',quality:54,clip:{x:0,y:0,width,height,scale:width>600?.62:1}})
  for(const [i,row] of data.match(/.{1,2500}/g).entries())console.log('F6_CAPTURE',label,i,row)
}
const click=(tab,selector)=>tab.evaluate("document.querySelector("+JSON.stringify(selector)+").click()")
const key=(tab,key,down)=>tab.invoke('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key})
const held=(i,k,x)=>until(()=>room.seats[i].held?.a[k]===x,'sample '+i+' '+k)
const clickRoute=(tab,needle)=>tab.evaluate("Array.from(el('routes').children).find(b=>b.textContent.includes("+JSON.stringify(needle)+")).click()")
try{
  await launch()
  await chrome(join(dir,'desktop'),async desktop=>chrome(join(dir,'phone'),async phone=>{
    const a=await desktop(link(0)),b=await phone(link(1),{mobile:true})
    const w=room.w,ref=frontier()
    const [sa,sb]=room.seats
    const edit=[{x:500,y:500,tile:':'}]
    for(const world of [w,ref])editSurface(world,world.regions[1],edit)
    function steps(n,lead={},guest={},orders=[]){
      const at=performance.now()
      for(let i=0;i<n;i++){
        assert(room.step(at))
        const {all}=direct(ref,lead,guest,i?[]:orders)
        compare(w,ref,room.lastEffects,all)
      }
    }
    await ready(a,1);await ready(b,4)
    const other=await phone(link(1),{mobile:true})
    await until(async()=>await status(other)==='Already in use','duplicate profile')
    await other.close()
    await click(b,'#zoom')
    assert.equal(await b.evaluate('frameView.cols'),15)
    await click(b,'#zoom');await click(b,'#zoom')
    await clickRoute(b,'basin')
    const basin=w.regions[1].id
    await held(1,'travel',basin)
    steps(12,{}, {travel:basin})
    await ready(b,4)
    // Touch steer. Keep the real touch held for the fixed-step segment.
    const xy=await b.evaluate("(()=>{const r=document.querySelector('[data-dir=\"1,0\"]').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()")
    await b.invoke('Emulation.setTouchEmulationEnabled',{enabled:true})
    await b.invoke('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[xy]})
    await held(1,'dx',1)
    steps(310,{},{dx:1})
    await b.invoke('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await held(1,'dx',0)
    await ready(b,4);await ready(a,1)
    assert(w.heroes[3].x>80&&w.heroes[4].trip)
    await click(a,'#trial');await click(b,'#burst')
    await until(()=>sa.head?.cmd==='trial'&&sb.head?.cmd==='burst','trial and Burst')
    steps(1,{},{burst:true},[[1,'trial']])
    assert.equal((await ready(a,1)).place,'Crown trial')
    assert.match((await ready(b,4)).flash,/Burst/)
    assert.equal(await a.evaluate("state.view.pages&&Object.keys(state.view.pages).length"),0)
    await shot(a,'rowan');await shot(b,'mira')
    await key(b,'ArrowLeft',true);await key(a,' ',true)
    await held(0,'attack',true);await held(1,'dx',-1)
    steps(12,{attack:true},{dx:-1})
    await key(a,' ',false)
    await ready(a,1)
    await held(0,'attack',false)
    steps(298,{},{dx:-1})
    await key(b,'ArrowLeft',false)
    await held(1,'dx',0)
    await ready(b,4)
    await clickRoute(b,'vale')
    await held(1,'travel',w.regions[0].id)
    steps(4,{}, {travel:w.regions[0].id})
    await ready(a,1);await ready(b,4)
    const boss=w.regions[0].beasts.find(o=>o.boss)
    await clickRoute(b,'Howler');await held(1,'prey',boss.id)
    steps(32,{}, {prey:boss.id})
    await ready(a,1)
    await clickRoute(a,'Howler');await held(0,'prey',boss.id)
    const before=w.heroes[3].kills
    const dropped=new Set(),rejoins=[]
    server.prependListener('request',(req,res)=>{
      const i=room.seats.findIndex(s=>'Bearer '+s.token===req.headers.authorization)
      if(!boss.spawn||i<0)return
      if(!dropped.has(i)){
        dropped.add(i)
        // A connection closed before response headers can be retried by the
        // browser itself. Deliver the header and only half the declared body.
        res.end=body=>{
          console.log('F6 truncating',i,body.length)
          res.write(body.subarray(0,body.length>>1))
          setTimeout(()=>res.destroy(),i===1?60:760)
        }
      }
    })
    const exchange=room.exchange.bind(room)
    room.exchange=(s,m,t)=>{
      if(boss.spawn&&'join' in m)rejoins.push(s.id)
      return exchange(s,m,t)
    }
    for(let i=0;!boss.spawn&&i<50;i++)steps(1,{prey:boss.id},{prey:boss.id})
    assert.equal(w.heroes[3].kills,before+1)
    assert.equal(boss.spawn,w.regions[0].clock+600)
    await until(()=>sa.gen===2&&sb.gen===2,'lost reply reconnect')
    assert.deepEqual(rejoins,[4,1])
    await ready(b,4);await ready(a,1)
    await b.invoke('Page.reload')
    await until(()=>sb.gen===3,'reload')
    await ready(b,4)
    assert(await vault.save())
    const snapshot=await encode(w),old=sb.token
    await a.close();await b.close()
    await stop()
    await launch()
    assert.equal(await encode(room.w),snapshot)
    assert.equal(room.w.heroes[4].trip.phase,'out')
    const stale=await desktop(origin+'/#'+old)
    await until(async()=>/Expired/.test(await status(stale)),'old invitation rejected')
    await stale.close()
    const reversed=await desktop(link(1)),mobile=await phone(link(0),{mobile:true})
    await ready(reversed,4);await ready(mobile,1)
    assert.equal(await reversed.evaluate('state.durable'),w.tick)
    assert.equal(await reversed.evaluate('state.view.self.kills'),before+1)
    console.log('F6_STORY',JSON.stringify({rows,rejoins,deadline:boss.spawn,regional:w.regions[0].clock,
      reward:w.heroes.slice(3,4).map(({xp,kills,gold,mastery})=>({xp,kills,gold,mastery})),arden:w.heroes[4].trip.phase}))
  }))
}finally{
  if(server?.listening)await stop()
  rmSync(dir,{recursive:true,force:true})
}
