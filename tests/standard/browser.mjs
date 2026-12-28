// Launch the unmodified standalone file. Instrument the browser, not the engine.
import {visit} from './spire.mjs'
import {chrome} from '../large/chrome.mjs'
import {encode,decode} from '../../src/persistence/codec.ts'
import {mkdtemp,rm,readdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'

const url=pathToFileURL(resolve(process.env.WOB_STANDARD||'Standard.html')).href
const preload=`
window.answers=[];window.questions=[];window.samples=[];window.surfaces=[]
window.confirm=m=>{questions.push(m);return answers.shift()??true}
const raf=window.requestAnimationFrame.bind(window)
window.requestAnimationFrame=fn=>raf(t=>{
  const start=performance.now()
  fn(t)
  if(document.querySelector('#place')?.textContent==='Basin')samples.push(performance.now()-start)
})
const image=CanvasRenderingContext2D.prototype.drawImage
CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
  if(this.canvas.id==='map'&&source instanceof HTMLCanvasElement)surfaces.push([source.width,source.height])
  return image.call(this,source,...args)
}
`
const opts={selector:'#creator',preload,offline:true}
async function wait(t,expr,timeout=25000){
  const until=Date.now()+timeout
  do{if(await t.evaluate('!!('+expr+')'))return;await sleep(40)}while(Date.now()<until)
  throw Error('Waiting for '+expr+' · '+await t.evaluate('document.body.innerText.slice(-460)'))
}
async function key(t,key){
  for(const type of ['keyDown','keyUp'])await t.invoke('Input.dispatchKeyEvent',{type,key})
}
async function tap(t,selector,mobile=false){
  const {x,y}=await t.evaluate(`(()=>{
    const e=document.querySelector(`+JSON.stringify(selector)+`)
    e.scrollIntoView({block:'center',behavior:'instant'})
    const r=e.getBoundingClientRect()
    return {x:r.left+r.width/2,y:r.top+r.height/2}
  })()`)
  if(mobile){
    await t.invoke('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    await t.invoke('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await sleep(100)
  }else for(const type of ['mousePressed','mouseReleased'])
    await t.invoke('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1})
}
async function capture(t,name){
  const {data}=await t.invoke('Page.captureScreenshot',{format:'jpeg',quality:65})
  for(const [i,part] of data.match(/.{1,2400}/g).entries())console.log('G_CAPTURE',name,i,part)
}
async function start(t,size,mobile=false){
  await t.evaluate(`document.querySelector('#seed').value='1';document.querySelector('#size').value='`+size+`'`)
  await tap(t,'#creator button[type=submit]',mobile)
  await wait(t,"document.querySelector('#title').hidden")
  assert.match(await t.evaluate("document.querySelector('#name').innerText"),/Lv\. 1/)
}
async function walk(t,selector,mobile=false){
  if(mobile)await tap(t,'#travel',true)
  else await key(t,'m')
  await wait(t,"document.querySelector('#modal').open")
  await tap(t,selector,mobile)
  await wait(t,"!document.querySelector('#modal').open")
}
const basin="document.querySelector('#title').hidden && !document.querySelector('#play').hidden && document.querySelector('#place').textContent==='Basin'"
const saved="document.querySelector('#saved').textContent.startsWith('Saved · ')"
async function field(tab,mobile){
  const t=await tab(url,{...opts,mobile,blocked:true})
  if(mobile)await t.invoke('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
  assert.equal(await t.evaluate("document.querySelector('#size').value"),'256')
  await t.evaluate("localStorage.setItem('wob.world.v3.civ3.a','kept');localStorage.setItem('wob.world.v4.a','current')")
  await wait(t,"document.querySelector('#tools [data-icon=book]')?.dataset.drawn==='1'")
  await capture(t,mobile?'phone-start':'start')
  if(mobile){
    await tap(t,'#tools [data-act=guide]',true)
    await wait(t,"document.querySelector('#modal').open")
    await tap(t,'[data-act="close"]',true)
    await tap(t,'#heroName',true)
    assert.equal(await t.evaluate("document.activeElement.id"),'heroName')
    await t.evaluate("const nameField=document.querySelector('#heroName');nameField.select()")
    await t.invoke('Input.insertText',{text:'Alexandria North'})
    await t.evaluate("document.activeElement.blur()")
  }
  await start(t,mobile?256:1000,mobile)
  if(mobile)assert.match(await t.evaluate("document.querySelector('#name').innerText"),/Alexandria North/)
  assert.match(await t.evaluate('questions.join(" ")'),/storage unavailable/i)
  await walk(t,'[data-act="gate-wob.frontier:basin"]',mobile)
  await wait(t,basin)
  await wait(t,"document.querySelector('#saved').textContent.includes('Portable')")
  for(let mode=0;mode<2;mode++){
    for(const cols of mobile?[21,15,27]:[35,25,45]){
      await wait(t,"document.querySelector('#map').width==="+cols*16)
      await sleep(150)
      if(cols===(mobile?21:35))await capture(t,(mobile?'phone':'desk')+(mode?'-ascii':'-pixel'))
      await tap(t,'#zoom',mobile)
    }
    await tap(t,'#menuButton',mobile)
    await tap(t,'[data-act="view"]',mobile)
  }
  await walk(t,'[data-act="trail-1"]',mobile)
  await wait(t,"/^5, 10 ·/.test(document.querySelector('#tip').textContent)")
  await wait(t,'samples.length>=60')
  assert.equal(await t.evaluate("localStorage.getItem('wob.world.v4.a')==='current'&&localStorage.getItem('wob.world.v3.civ3.a')"),'kept')
  assert.equal(await t.evaluate("performance.getEntriesByType('resource').filter(r=>/^https?:/.test(r.name)).length"),0)
  const {times,sizes}=await t.evaluate('({times:samples,sizes:surfaces})')
  assert.ok(sizes.length&&sizes.every(([w,h])=>w<=720&&h<=432))
  if(!mobile)assert.ok(sizes.some(([w,h])=>w===720&&h===432))
  times.sort((a,b)=>a-b)
  const pct=n=>times[Math.ceil(n*times.length)-1]
  console.log('G_FRAMES',JSON.stringify({mobile,n:times.length,p50:pct(.5),p95:pct(.95),p99:pct(.99),max:pct(1),
    surfaces:[...new Set(sizes.map(s=>s.join('x')))]}))
  if(mobile){
    await t.invoke('Emulation.setDeviceMetricsOverride',{width:844,height:390,mobile:true,deviceScaleFactor:1})
    await wait(t,"document.querySelector('#map').width===560")
    await t.invoke('Emulation.setDeviceMetricsOverride',{width:390,height:844,mobile:true,deviceScaleFactor:1})
    await wait(t,"document.querySelector('#map').width===336")
  }
  assert.equal(await t.evaluate('document.documentElement.scrollWidth<=innerWidth'),true)
  await t.close()
}
const root=await mkdtemp(join(tmpdir(),'wob-standard-'))
try{
  await chrome(join(root,'camera'),async tab=>{for(const mobile of [false,true])await field(tab,mobile)})
  await visit(join(root,'Sun-Spire-3073.wob.json'))
  for(const size of [128,256])await storage(join(root,'verified-'+size),size)
  console.log('G_BROWSER PASS')
}finally{await rm(root,{recursive:true,force:true})}

async function storage(profile,size){
  const choose='[data-act^="world-"]',menu='[data-act="worlds"]',label="document.querySelector('dialog[open] [data-act^=world-]')"
  const tick="Number(document.querySelector('#saved').textContent.match(/[0-9]+/)?.[0])"
  async function file(t,path){
    const {root}=await t.invoke('DOM.getDocument')
    const {nodeId}=await t.invoke('DOM.querySelector',{nodeId:root.nodeId,selector:'#import'})
    await t.invoke('DOM.setFileInputFiles',{nodeId,files:[path]})
  }
  const download=join(root,'downloads-'+size)
  let receipt,portable
  await chrome(profile,async(tab,call)=>{
    await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:download})
    const a=await tab(url,opts)
    await a.evaluate("localStorage.setItem('wob.world.v3.civ3.a','original');localStorage.setItem('wob.world.v4.a','current')")
    await start(a,size)
    await walk(a,'[data-act="gate-wob.frontier:basin"]')
    await wait(a,basin)
    await tap(a,'#menuButton')
    await wait(a,saved)
    receipt=await a.evaluate(tick)
    assert.ok(receipt>=11)
    await tap(a,'[data-act="export"]')
    for(let n=0;n<120;n++){
      await sleep(60)
      const name=(await readdir(download).catch(()=>[])).find(s=>s.endsWith('.json'))
      if(name){portable=join(download,name);break}
    }
    assert.ok(portable)
    const raw=await readFile(portable,'utf8'),w=await decode(raw)
    assert.equal(w.tick,receipt)
    assert.equal(w.regions[1].width,size)
    assert.equal(w.regions[1].ranges?.length,size===256?16:undefined)
    assert.equal(await encode(w),raw)
    const b=await tab(url,opts)
    await tap(b,menu);await wait(b,label)
    const text=await b.evaluate(label+'.innerText')
    assert.ok(text.includes('Rowan')&&text.includes('Seed 1')&&text.includes('Tick '+receipt))
    await tap(b,choose);await wait(b,basin);await wait(b,saved)
    await tap(b,'#menuButton');await wait(b,saved)
    await a.invoke('Page.bringToFront')
    await tap(a,'[data-act="retrySave"]')
    await wait(a,"document.querySelector('#saved').textContent.startsWith('Unsaved')")
    await a.close()
    await b.invoke('Page.bringToFront')
    await tap(b,'[data-act="home"]')
    await wait(b,"!document.querySelector('#title').hidden")
    // A deliberately malformed file and a cancelled import cannot add copies.
    const broken=join(root,'truncated.json')
    await writeFile(broken,raw.slice(0,-20))
    await file(b,broken)
    await wait(b,"document.querySelector('#modal').innerText.includes('Expedition paused')")
    await tap(b,'[data-act="close"]')
    const count=await b.evaluate('questions.length')
    await b.evaluate('answers.push(false)')
    await file(b,portable);await wait(b,'questions.length>'+count)
    await tap(b,menu);await wait(b,label)
    assert.equal(await b.evaluate("document.querySelectorAll('[data-act^=world-]').length"),1)
    await tap(b,'[data-act="close"]')
    await file(b,portable);await wait(b,basin);await wait(b,saved)
    await tap(b,'#menuButton');await wait(b,saved)
    assert.equal(await b.evaluate("localStorage.getItem('wob.world.v4.a')==='current'&&localStorage.getItem('wob.world.v3.civ3.a')"),'original')
    await tap(b,'[data-act="home"]')
    await wait(b,"!document.querySelector('#title').hidden")
    await tap(b,menu);await wait(b,label)
    assert.equal(await b.evaluate("document.querySelectorAll('[data-act^=world-]').length"),2)
    console.log('G_BEFORE_RESTART two copies confirmed')
    await b.close()
  })
  await chrome(profile,async tab=>{
    const a=await tab(url,opts)
    await tap(a,menu);await wait(a,label)
    assert.equal(await a.evaluate("document.querySelectorAll('[data-act^=world-]').length"),2)
    await tap(a,choose);await wait(a,basin);await wait(a,saved)
    assert.ok(await a.evaluate(tick)>=receipt)
    await tap(a,'#menuButton');await wait(a,saved)
    await tap(a,'[data-act="home"]')
    await wait(a,"!document.querySelector('#title').hidden")
    // Damage the latest root of each of the disposable copies only.
    const count=await a.evaluate(`(async()=>{
      const db=await new Promise((ok,no)=>{const r=indexedDB.open('wob-standard-v1');r.onsuccess=()=>ok(r.result);r.onerror=no})
      const tx=db.transaction('records','readwrite'),s=tx.objectStore('records'),q=s.openCursor()
      const latest={}
      return await new Promise((ok,no)=>{
        q.onsuccess=()=>{
          const c=q.result
          if(c){
            if(c.key.includes('/root/')){
              const r=JSON.parse(c.value)
              if(!latest[r.id]||latest[r.id].serial<r.serial)latest[r.id]={key:c.key,serial:r.serial}
            }
            c.continue()
          }else for(const {key} of Object.values(latest))s.put('broken',key)
        }
        tx.onabort=no
        tx.oncomplete=()=>{db.close();ok(Object.keys(latest).length)}
      })
    })()`)
    assert.equal(count,2)
    await tap(a,menu);await wait(a,label)
    assert.match(await a.evaluate(label+'.innerText'),/Recovered/)
    await tap(a,choose);await wait(a,basin);await wait(a,saved)
    console.log('G_STORAGE',JSON.stringify({size,receipt,copies:count,restart:true,takeover:true,fallback:true,portable:true}))
    await tap(a,'#menuButton');await wait(a,saved)
    await tap(a,'[data-act="home"]');await wait(a,"!document.querySelector('#title').hidden")
    if(size===256){
      await file(a,resolve('tests/encounters/Rowan-207-return-803.wob.json'))
      await wait(a,basin);await wait(a,saved)
      await wait(a,"/^116, 8 ·/.test(document.querySelector('#tip').textContent)")
      await walk(a,'[data-act="gate-wob.base:vale"]')
      await a.invoke('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space'})
      await wait(a,"document.querySelector('#place').textContent==='The Vale'",90000)
      await a.invoke('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space'})
      await tap(a,'#menuButton');await wait(a,saved)
      const returned=await a.evaluate(tick)
      assert(returned>803)
      console.log('G21_CHROME seed 207 returned to the Vale and saved',returned)
      // Start a real trail from the reviewed portable world. No world or
      // simulation access from the test. Require forward progress past x=22.
      await tap(a,'[data-act="home"]')
      await wait(a,"!document.querySelector('#title').hidden")
      await file(a,resolve('tests/encounters/Rowan-301-east-11.wob.json'))
      await wait(a,basin)
      await wait(a,saved)
      const tip="document.querySelector('#tip').textContent"
      await wait(a,"/^14, 8 ·/.test("+tip+")")
      await walk(a,'[data-act="trail-12"]')
      await wait(a,tip+".includes('Sun Spire')")
      const trace=[]
      for(let i=0;i<10;i++){
        const type=i%2?'keyUp':'keyDown'
        await a.invoke('Input.dispatchKeyEvent',{type,key:' ',code:'Space'})
        await sleep(1000)
        const label=await a.evaluate(tip)
        assert.match(label,/Sun Spire/)
        assert.equal(await a.evaluate("document.querySelector('#modal').open"),false)
        trace.push([type,label])
      }
      await wait(a,"parseInt("+tip+")>=40")
      await capture(a,'walk301')
      await key(a,'a')
      await wait(a,tip+".includes('M · Basin trails')")
      await sleep(400)
      const stop=await a.evaluate(tip)
      await sleep(700)
      assert.equal(await a.evaluate(tip),stop)
      await tap(a,'#menuButton')
      await wait(a,saved)
      const at=await a.evaluate(tick)
      assert(at>65)
      console.log('G22_KEYS',JSON.stringify({trace,stop,at}))
      // A paused walk has no saved direction. Reissue it in the real menu,
      // without a movement key, attack input or access to simulation state.
      await tap(a,'[data-act="home"]')
      await wait(a,"!document.querySelector('#title').hidden")
      await file(a,resolve('tests/encounters/boundary/rowan-809-quiet-1809.wob.json'))
      await wait(a,basin)
      await wait(a,saved)
      await wait(a,"/^63, 4 ·/.test("+tip+")")
      await walk(a,'[data-act="trail-12"]')
      await wait(a,tip+".includes('Sun Spire') && parseInt("+tip+")>=75")
      assert.equal(await a.evaluate("document.querySelector('#modal').open"),false)
      const east=await a.evaluate(tip)
      await capture(a,'walk809')
      await tap(a,'#menuButton')
      await wait(a,saved)
      const committed=await a.evaluate(tick)
      assert(committed>1809)
      console.log('G23_WALK',JSON.stringify({east,committed}))
      // Import the actual pre-warning states. Only one walk request per
      // world. After the first test keep Space released for the second.
      if(process.env.WOB_SMALL)for(const [seed,start,x,attack] of [[1006,413,61,true],[1007,349,93,false]]){
        await tap(a,'[data-act="home"]')
        await wait(a,"!document.querySelector('#title').hidden")
        await file(a,join(process.env.WOB_SMALL,seed+'-before.json'))
        await wait(a,basin)
        await wait(a,saved)
        await wait(a,"parseInt("+tip+")==="+x)
        await walk(a,'[data-act="gate-wob.base:vale"]')
        if(attack)await a.invoke('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space'})
        await wait(a,"document.querySelector('#place').textContent==='The Vale'",90000)
        if(attack)await a.invoke('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space'})
        await tap(a,'#menuButton')
        await wait(a,saved)
        const home=await a.evaluate(tick)
        assert(home>start)
        console.log('G24_CHROME',JSON.stringify({seed,start,x,attack,home}))
      }
      return
    }
    await file(a,join(root,'Sun-Spire-3073.wob.json'))
    await wait(a,basin);await wait(a,saved)
    await walk(a,'[data-act="trail-12"]')
    await wait(a,"/^799, 760 ·/.test(document.querySelector('#tip').textContent)")
    await capture(a,'spire')
    await key(a,'m')
    await wait(a,"document.querySelector('#modal').innerText.includes('✓ Sun Spire')")
    console.log('G_SPIRE imported handoff and walked to 799,760')
  })
}
