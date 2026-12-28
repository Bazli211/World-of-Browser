import {checkAtlas} from './geography/atlas-browser.mjs'
// Native Chrome input dispatch against a disposable copy of the offline build.
// The harness controls time, makes repeatable setups and observes the actual
// intent passed to tick(). It never calls a pointer handler or the inverse.
import {readFileSync,writeFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
import pack from '../content/packs/reedwater.json' with {type:'json'}

function hooks(pack){
  const e=modules.engine
  let t=performance.now()
  map.addEventListener('click',e=>{if(e.isTrusted)window.activated=true})
  window.probe={
    setup(x=3,y=24){
      const w=modules.storage.stagePack(e.createWorld(42,'Arden',0,0),pack)
      for(let i=0;i<12;i++)e.tick(w,{travel:pack.region.id})
      Object.assign(e.player(w),{x,y})
      start(w)
    },
    state(){
      const h=e.player(world),r=region(world),b=map.getBoundingClientRect()
      return {v:view,tick:world.tick,place:h.regionId,hero:h.id,x:h.x,y:h.y,kills:h.kills,
        content:r.id,ascii,overflow:document.documentElement.scrollWidth-innerWidth,
        left:b.left,top:b.top,width:b.width,height:b.height,canvas:[map.width,map.height],crown:world.crowns[0]}
    },
    step(n=1){
      for(let i=0;i<n;i++)advance(t+=100)
      draw(t)
      return window.intent
    },
    play(id){action(id);draw(t)},
    reset(){clearInput();window.intent=null;window.activated=false},
    switch(){
      switchHero(world,{name:'Kara',race:1,affinity:2},'dormant')
      start(world)
    },
    enemy(){
      const b=region(world).beasts.find(b=>!b.spawn&&b.x>14&&b.x<68&&b.y>9&&b.y<40)
      Object.assign(player(world),{x:b.x,y:b.y})
      draw(t)
      return {x:b.x,y:b.y,id:b.id}
    },
    duel(){
      for(let i=0;i<240&&!world.crowns[0];i++)this.step()
      this.play('trial')
    },
    finish(){
      for(let i=0;i<245&&view.area==='arena';i++)this.step()
    },
    sample(){
      const values=[]
      for(let i=0;i<61;i++){
        const begin=performance.now()
        draw(t+i*33)
        map.getContext('2d').getImageData(0,0,1,1)
        if(i)values.push(performance.now()-begin)
      }
      values.sort((a,b)=>a-b)
      return [29,56,59].map(i=>+values[i].toFixed(2))
    }
  }
}

const html=readFileSync(process.env.WOB_HTML||new URL('../index.html',import.meta.url),'utf8')
const instrumented=html.replace('<script>','<script>window.requestAnimationFrame=()=>0;</script><script>')
  .replace('const fx=tick(w,input)','window.intent=structuredClone(input);const fx=tick(w,input)')
  .replace('icons();requestAnimationFrame(frame)',()=> 'icons();('+hooks.toString()+')('+JSON.stringify(pack)+')')
assert.ok(instrumented.includes('window.probe=')&&instrumented.includes('window.intent=structuredClone'))
const dir=mkdtempSync(join(tmpdir(),'wob-camera-')),file=join(dir,'game.html')
writeFileSync(file,instrumented)
const child=spawn(process.env.CHROME_BIN||'google-chrome',[
  '--headless','--disable-gpu','--disable-background-networking','--no-first-run',
  '--remote-debugging-port=0','--user-data-dir='+dir,pathToFileURL(file).href
],{stdio:'ignore',timeout:110000})
let socket
try{
  const active=join(dir,'DevToolsActivePort')
  let tab
  for(let i=0;i<600&&!tab;i++){
    await sleep(100)
    if(!existsSync(active))continue
    const port=Number(readFileSync(active,'utf8').split('\n')[0])
    if(!port)continue
    const list=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()
    tab=list.find(t=>t.type==='page'&&t.url.endsWith('/game.html'))
  }
  assert.ok(tab,'Chrome did not open fixture')
  socket=new WebSocket(tab.webSocketDebuggerUrl)
  await once(socket,'open')
  const pending=new Map()
  let id=0
  socket.onmessage=event=>{
    const msg=JSON.parse(event.data)
    if(msg.id)pending.get(msg.id)?.(msg)
  }
  function send(method,params={}){
    const key=++id
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Timeout '+method)),15000)
      pending.set(key,msg=>{
        clearTimeout(timer);pending.delete(key)
        if(msg.error)reject(Error(JSON.stringify(msg.error)))
        else resolve(msg.result)
      })
      socket.send(JSON.stringify({method,params,id:key}))
    })
  }
  async function js(expression){
    const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
    if(r.exceptionDetails)throw Error(expression+' '+r.exceptionDetails.exception?.description)
    return r.result.value
  }
  for(let i=0;i<200&&!await js('!!window.probe');i++)await sleep(50)
  const state=()=>js('probe.state()')
  const resize=async(width,height,mobile)=>{
    await send('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1.25})
    await send('Emulation.setTouchEmulationEnabled',{enabled:mobile})
    await js("dispatchEvent(new Event('resize'))")
    const a=await state()
    assert.ok(a.overflow<=1)
    assert.notEqual(a.width/a.v.cols,Math.round(a.width/a.v.cols))
    assert.deepEqual(a.canvas,[a.v.cols*a.v.size,a.v.rows*a.v.size])
  }
  const key=(key,type='keyDown')=>send('Input.dispatchKeyEvent',{key,type})
  let picks=0
  for(const touch of [false,true]){
    const label=touch?'touch':'mouse'
    async function point(x,y){
      if(touch){
        await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
        await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      }else{
        for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1})
      }
      for(let i=0;i<50;i++){
        if(await js('window.activated'))return
        await sleep(20)
      }
      assert.fail('No trusted '+label+' click at '+x+', '+y)
    }
    async function target(x,y,expected){
      await js('probe.reset()')
      const a=await state(),v=a.v
      const px=a.left+(x+.5-v.x)*a.width/v.cols,py=a.top+(y+.5-v.y)*a.height/v.rows
      assert.ok(px>a.left&&px<a.left+a.width&&py>a.top&&py<a.top+a.height)
      await point(px,py)
      const input=await js('probe.step()')
      assert.deepEqual(input,expected,JSON.stringify({label,x,y,a,px,py,input,expected}))
      picks++
    }
    await js('probe.setup()')
    await resize(touch?393:1333,touch?863:841,touch)
    if(touch)await js("probe.play('view')")
    assert.equal((await state()).ascii,touch)
    for(const x of [0,79])for(const y of [0,47]){
      const u=x?78:1,v=y?46:1
      await js('probe.setup('+(x?77:2)+','+(y?45:2)+')')
      await target(x,y,{})
      await target(u,v,{goal:{x:u,y:v}})
    }
    await js('probe.setup(40,24)')
    const before=await state()
    await js("probe.play('zoom')")
    const z=await state()
    assert.equal(z.tick,before.tick)
    assert.notEqual(z.v.cols,before.v.cols)
    await resize(touch?407:1253,touch?889:799,touch)
    await target(41,24,{goal:{x:41,y:24}})
    const b=await js('probe.enemy()')
    await target(b.x,b.y,{prey:b.id})
    await js("probe.play('zoom');probe.setup(76,24);probe.switch()")
    const other=await state()
    assert.equal(other.hero,4)
    assert.equal(other.v.area,'wob.base:vale')
    assert.ok(other.v.x<0||other.v.y<0)
    await target(Math.max(0,Math.ceil(other.v.x)),Math.ceil(other.v.y),{})
    await target(29,10,{goal:{x:29,y:10}})
    await js("probe.play('take1')")
    assert.equal((await state()).v.actor,1)
    await target(75,24,{goal:{x:75,y:24}})
    await js("probe.play('zoom');probe.setup()")
    await target(3,24,{travel:'wob.base:vale'})
    assert.equal((await state()).place,'wob.base:vale')
    await js('probe.setup()')
    await key('d');await key(' ')
    await js('probe.step(145)')
    await key('d','keyUp')
    await js('probe.step(10)')
    const end=await state()
    assert.ok(end.x===76&&end.kills>0&&end.v.x>30,JSON.stringify(end))
    await js('probe.duel()')
    assert.equal((await state()).v.area,'arena')
    await target(7,4,{goal:{x:7,y:4}})
    await js('probe.finish()')
    await key(' ','keyUp')
    const back=await state()
    assert.equal(back.v.area,pack.region.id)
    assert.deepEqual([back.x,back.y,back.hero],[76,24,1])
    await target(77,24,{goal:{x:77,y:24}})
    console.log('PASS · camera fixture',label,'bridge kills',end.kills,'render ms median/p95/max',await js('probe.sample()'))
  }
  console.log('PASS · camera inputs',picks)
  // Use the unmodified candidate in the same disposable Chrome process. Seed
  // its storage before boot, then use the real menu and download to disk.
  const old=readFileSync(new URL('./fixtures/room-051.json',import.meta.url),'utf8')
  const packed=JSON.stringify({rev:93,world:old})
  const clean=join(dir,'rollback.html'),out=join(dir,'Vale-42-before-upgrade-1800.wob.json')
  writeFileSync(clean,html)
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dir})
  await send('Page.enable')
  await send('Page.addScriptToEvaluateOnNewDocument',{source:
    "if(location.pathname.endsWith('/rollback.html')){localStorage.clear();localStorage.setItem('wob.world.v3.b',"+JSON.stringify(packed)+")}"})
  await send('Page.navigate',{url:pathToFileURL(clean).href})
  for(let i=0;i<150;i++){
    await sleep(100)
    try{if(await js(`location.pathname.endsWith('/rollback.html')&&!!document.querySelector('[data-act="resume"]')`))break}catch{}
  }
  const click=id=>js(`document.querySelector('[data-act="${id}"]').click()`)
  await click('resume')
  // Keep both real rotations distinct even when the browser grants Web Locks asynchronously.
  const settled=()=>js('navigator.locks?.request("wob.classic",()=>{})')
  await settled()
  await js("dispatchEvent(new Event('blur'))")
  await settled()
  await click('menu')
  await js(`document.querySelector('dialog [data-act="previous"]').click()`)
  assert.equal(await js("document.querySelector('dialog').innerText.includes('0.5.1')"),true)
  await click('original-0')
  for(let i=0;i<150&&!existsSync(out);i++)await sleep(100)
  assert.equal(readFileSync(out,'utf8'),old)
  assert.equal(await js("localStorage.getItem('wob.world.v3.b')"),packed)
  assert.equal(await js("modules.storage.slots.every(k=>!!localStorage.getItem(k))"),true)
  console.log('PASS · original 0.5.1 save downloaded from the upgraded game',Buffer.byteLength(old),'bytes')
  await checkAtlas(dir,js,send)
}finally{
  socket?.close()
  if(child.exitCode===null){const closed=once(child,'close');child.kill();await closed}
  rmSync(dir,{recursive:true,force:true,maxRetries:6})
}
