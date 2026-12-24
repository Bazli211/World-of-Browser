// Real Chrome input and HTTP. Each branch starts from the same portable
// pre-trial bytes. Advance the single host clock only after input admission.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import {chrome} from './chrome.mjs'
import {approach,point} from './trial-route.mjs'
import {Room} from '../../host/large/room.mjs'
import {serve} from '../../host/large/server.mjs'
import {frontier} from '../../host/large/world.mjs'
import {command} from '../../src/engine.ts'
import {duelFor,ring} from '../../src/arena.ts'
import {encode,decode} from '../../src/persistence/codec.ts'

const log=(kind,row)=>console.log('F1_'+kind,JSON.stringify(row))
async function until(test,label){
  const end=Date.now()+9000
  do{
    if(await test())return
    await sleep(20)
  }while(Date.now()<end)
  throw Error('Timed out awaiting '+label)
}
async function synced(tab,id,tick){
  await until(()=>tab.evaluate("el('status').textContent==='Connected'&&state?.tick==="+tick+
    "&&state.view.self.id==="+id+"&&!el('controls').disabled"),'hero '+id+' at '+tick)
  return tab.evaluate(`(()=>{
    const v=state.view,h=v.entities['h'+v.self.id]
    return {xy:[h.x,h.y],coord:el('coord').textContent,ctx:v.ctx,rev:state.rev,ack:state.ack,
      map:frameView.area,area:v.area.id,arena:v.area.arena,cols:frameView.cols,
      buffered:queue.length+(head?1:0),fields:Object.keys(v.pages).length}
  })()`)
}
function position(view,xy){
  assert.deepEqual(view.xy,xy)
  assert.equal(view.coord,'X '+xy[0]+'  Y '+xy[1])
  assert.equal(view.map,view.area)
}
const key=(tab,key,down)=>tab.invoke('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key})
async function press(tab,k){await key(tab,k,true);await key(tab,k,false)}
async function tap(tab,mobile,selector,tile){
  const {x,y}=await tab.evaluate(`(()=>{
    const node=document.querySelector(${JSON.stringify(selector)})
    node.scrollIntoView({block:'center',behavior:'instant'})
    const r=node.getBoundingClientRect(),p=${JSON.stringify(tile??null)},f=frameView
    return {x:r.left+r.width*(p?(p.x-f.x+0.5)/f.cols:0.5),
            y:r.top+r.height*(p?(p.y-f.y+0.5)/f.rows:0.5)}
  })()`)
  if(mobile){
    await tab.invoke('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    await tab.invoke('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }else{
    for(const type of ['mousePressed','mouseReleased'])
      await tab.invoke('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1})
  }
}
async function screenshot(tab,label){
  const {data}=await tab.invoke('Page.captureScreenshot',{format:'jpeg',quality:58})
  for(const [i,part] of data.match(/.{1,2400}/g).entries())console.log('F1_CAPTURE',label,i,part)
}
async function session(browsers,save,i,mobile,check){
  const room=new Room(await decode(save)),server=serve(room),tabs=[],errors=[]
  server.on('request',(req,res)=>res.on('finish',()=>{if(res.statusCode>=400)errors.push(res.statusCode)}))
  server.listen(0,'127.0.0.1')
  try{
    await once(server,'listening')
    const origin='http://127.0.0.1:'+server.address().port
    for(const [index,s] of room.seats.entries()){
      const phone=index===i?mobile:!mobile
      const t=await browsers[+phone](origin+'/#'+s.token,{mobile:phone})
      tabs.push(t)
      if(phone)await t.invoke('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
      await synced(t,s.id,room.w.tick)
      assert.deepEqual(await t.evaluate('[innerWidth,innerHeight]'),phone?[390,844]:[1360,940])
    }
    const tab=tabs[i],seat=room.seats[i],h=room.w.heroes[seat.id-1]
    await tab.invoke('Page.bringToFront')
    await until(()=>tab.evaluate('document.hasFocus()'),'active tab')
    const before=room.seats.map(s=>s.rev)
    const result=await check(room,tab,seat,h)
    const views=await Promise.all(tabs.map((t,j)=>synced(t,room.seats[j].id,room.w.tick)))
    const polls=views.map((v,j)=>v.rev-before[j])
    assert(polls.every(n=>n>0))
    assert.deepEqual(errors,[])
    return {...result,polls,errors}
  }finally{
    for(const tab of tabs)await tab.close()
    server.close()
    server.closeAllConnections()
  }
}
async function trial(browsers,save,i,mobile,axis,n,z,keyboard){
  const mode=keyboard?'keyboard':mobile?'touch':'mouse'
  const capture=!keyboard&&n===64&&axis===(mobile?'y':'x')&&z===0&&i===+mobile
  const reload=capture&&mobile
  return session(browsers,save,i,mobile,async(room,tab,s,h)=>{
    const w=room.w,origin=point(h)
    assert.equal(h[axis],n)
    await tap(tab,mobile,'#trial')
    await until(()=>s.head?.cmd==='trial','challenge')
    assert(room.step())
    let initial=await synced(tab,h.id,w.tick)
    assert(initial.arena&&initial.ack===1&&!initial.fields)
    if(reload){
      const gen=s.gen
      await tab.invoke('Page.reload')
      await until(()=>s.gen===gen+1,'same-tab trial rejoin')
      initial=await synced(tab,h.id,w.tick)
      await tab.invoke('Page.bringToFront')
      await until(()=>tab.evaluate('document.hasFocus()'),'focus after reload')
    }
    position(initial,[2,4])
    for(let k=0;k<z;k++)await tap(tab,mobile,'#zoom')
    const cols=(mobile?[21,15,27]:[35,25,45])[z]
    await until(()=>tab.evaluate('frameView.cols==='+cols),'zoom '+z)
    if(capture)await screenshot(tab,mode+'-before')
    if(keyboard)await key(tab,'ArrowRight',true)
    else await tap(tab,mobile,'canvas',{x:6,y:4})
    await until(()=>keyboard?s.held?.a.dx===1:s.held?.a.goal?.x===6&&s.held.a.goal.y===4,mode+' goal')
    const at=s.held.until-600,path=[]
    for(let t=1;t<=4;t++){
      assert(room.step(at+t*100))
      assert.deepEqual(point(h),origin)
      path.push(point(duelFor(w,h).fighters.find(f=>f.id===h.id)))
    }
    assert.deepEqual(path,[[3,4],[3,4],[4,4],[4,4]])
    if(keyboard)await key(tab,'ArrowRight',false)
    const end=await synced(tab,h.id,w.tick)
    position(end,path.at(-1))
    assert(end.arena&&end.ctx===initial.ctx&&end.cols===cols)
    const tick=w.tick
    if(capture)await screenshot(tab,mode+'-after')
    // Let the trial settle normally without refreshing the last sample.
    for(let t=0;t<ring.duration&&duelFor(w,h);t++)assert(room.step(at+401))
    assert(!duelFor(w,h))
    const exit=await synced(tab,h.id,w.tick)
    assert(!exit.arena&&exit.ctx>initial.ctx&&exit.fields>0&&exit.area===h.regionId)
    position(exit,origin)
    const back=axis==='x'?'ArrowLeft':'ArrowUp'
    await key(tab,back,true)
    await until(()=>s.held?.a['d'+axis]===-1,'world movement')
    assert(room.step())
    await key(tab,back,false)
    assert.equal(h[axis],n-1)
    position(await synced(tab,h.id,w.tick),point(h))
    return {seat:s.id,axis,origin,mode,mobile,z,reload,ctx:initial.ctx,tick,path,display:end.coord,
      outcome:s.history[0].result,exit:exit.ctx,world:point(h)}
  })
}
async function skills(browsers,i,slot){
  const w=frontier(21,128),h=w.heroes[i?3:0]
  assert(command(w,h,'slot:'+slot+':'))
  const mobile=!!i
  return session(browsers,await encode(w),i,mobile,async(room,tab,s,actor)=>{
    async function unavailable(index){
      const ack=s.ack,n=s.sample
      assert(await tab.evaluate("el('s"+index+"').disabled"))
      await press(tab,String(index+1))
      await tap(tab,mobile,'#s'+index)
      await until(()=>s.sample>=n+3,'three continuing polls')
      const v=await synced(tab,s.id,room.w.tick)
      assert.equal(v.buffered,0)
      assert.equal(s.head,null)
      assert.equal(v.ack,ack)
      assert.equal(s.ack,ack)
      return s.sample-n
    }
    const continued=await unavailable(slot)
    await press(tab,'b')
    await until(()=>s.head?.cmd==='burst','next legal action')
    assert.equal(s.head.seq,1)
    assert(room.step())
    assert.equal((await synced(tab,s.id,1)).ack,1)
    assert.equal(s.events.filter(e=>e.kind==='burst').length,1)
    let cooldownPolls=0
    if(slot!==0){
      // Real key and button at readiness, then both during cooldown.
      if(slot===1)await press(tab,'1')
      else await tap(tab,mobile,'#s0')
      await until(()=>s.head?.cmd==='cast:0:wob.base:lance','equipped cast')
      assert(room.step())
      assert.equal((await synced(tab,s.id,2)).ack,2)
      assert(actor.build.ready['wob.base:lance']>2)
      cooldownPolls=await unavailable(0)
    }
    assert(s.history.every(o=>o.result.status==='applied'))
    assert.equal(s.history.length,slot===0?1:2)
    return {seat:s.id,empty:slot,continued,cooldownPolls,tick:room.w.tick,ctx:s.ctx,
      outcomes:s.history.map(o=>o.result)}
  })
}
const dir=await mkdtemp(join(tmpdir(),'trial-input-'))
try{
  await chrome(join(dir,'desktop'),desktop=>chrome(join(dir,'mobile'),async phone=>{
    const browsers=[desktop,phone],routes=new Map()
    let pairs=0
    for(const reverse of [false,true])for(const i of [0,1])for(const axis of ['x','y']){
      const mobile=!!i!==reverse,route=i+axis
      if(!routes.has(route))routes.set(route,await approach(i,axis))
      for(const n of [63,64]){
        const save=routes.get(route)[n]
        const zooms=!reverse&&axis==='x'&&n===64?[0,i+1]:[0]
        for(const z of zooms){
          log('CASE',{i,mobile,axis,n,z})
          const pointer=await trial(browsers,save,i,mobile,axis,n,z,false)
          log('MOVE',pointer)
          const keyRun=await trial(browsers,save,i,mobile,axis,n,z,true)
          assert.deepEqual(pointer.path,keyRun.path)
          log('MOVE',keyRun)
          pairs++
        }
      }
    }
    assert.equal(pairs,18)
    for(const i of [0,1])for(const slot of [0,1,2])log('SLOT',await skills(browsers,i,slot))
    log('COMPLETE',{pairs,slots:6})
  }))
}finally{await rm(dir,{recursive:true,force:true})}
