// Exercise the committed standalone page in disposable, shared Chrome profiles.
import {createServer} from 'node:http'
import {mkdtemp,rm,readFile,writeFile,mkdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
import {room} from '../../host/server.mjs'
import {chrome} from '../large/chrome.mjs'
import {slots,load,decode} from '../../src/storage.ts'
import {packet,store,paid} from '../integrity/examples.mjs'
import {sha} from '../forge/control.mjs'

const root=await mkdtemp(join(tmpdir(),'wob-pages-')),html=await readFile('index.html')
const file=pathToFileURL(resolve('index.html')).href
const http=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(html)})
http.listen(0,'127.0.0.1');await once(http,'listening')
const loop='http://127.0.0.1:'+http.address().port+'/'
const example=JSON.parse(await paid('.',2))
example.heroes[0].ore=8
const before=JSON.stringify(example),replacement=await paid('.',0)
const q=JSON.stringify
// Controlled animation clock, observable real localStorage calls and native lock grants.
// Downloads are captured at the Blob boundary. integrity/browser also checks files on disk.
function setup(){
  let t=0
  Object.defineProperty(performance,'now',{value:()=>t})
  window.requestAnimationFrame=f=>{window.nextFrame=f;return 1}
  window.step=n=>{while(n--)nextFrame(t+=100)}
  window.blobs=[]
  const url=URL.createObjectURL.bind(URL)
  URL.createObjectURL=b=>{blobs.push(b);return url(b)}
  HTMLAnchorElement.prototype.click=function(){}
  window.writes=[];window.grants=[];window.focusLog=[]
  for(const event of ['visibilitychange','blur','pageshow','pagehide'])addEventListener(event,e=>focusLog.push([event,document.visibilityState,e.persisted]),true)
  const set=Storage.prototype.setItem
  Storage.prototype.setItem=function(k,v){
    const value=set.call(this,k,v)
    if(k.startsWith('wob.world.v4'))writes.push([k,JSON.parse(v).rev])
    return value
  }
  const request=navigator.locks?.request.bind(navigator.locks)
  const now=Performance.prototype.now.bind(performance)
  window.drain=()=>request?.('wob.classic',()=>{})
  if(request)navigator.locks.request=(k,o,run)=>{
    if(k!=='wob.classic'||!run)return request(k,o)
    const start=now()
    return request(k,o,lock=>{
      const begin=now()
      try{return run(lock)}finally{grants.push([!!lock,begin-start,now()-begin,now()-start])}
    })
  }
  window.press=id=>{
    const node=[...document.querySelectorAll('[data-act="'+id+'"]')].find(x=>x.getClientRects().length&&!x.disabled)
    if(!node)throw Error('Unavailable '+id+' · '+document.body.innerText.slice(-500))
    node.click()
  }
}
const preload='('+setup.toString()+')()'
const visible='document.querySelector("dialog[open]")?.innerText||document.body.innerText'
const click=(p,id)=>p.evaluate('press('+q(id)+');drain()')
const snapshot=p=>p.evaluate(q(slots)+'.map(k=>localStorage.getItem(k))')
const state=values=>load(store(new Map(slots.map((k,i)=>[k,values[i]]))))
const values=side=>slots.map((_,i)=>packet(i===side?9:8,before))
const setSlots=(p,arr)=>p.evaluate(q(slots)+'.forEach((key,i)=>localStorage.setItem(key,'+q(arr)+'[i]))')
async function foreground(p){
  await p.invoke('Page.bringToFront')
  for(let j=0;j<80&&await p.evaluate('document.hidden');j++)await sleep(25)
  assert.equal(await p.evaluate('document.visibilityState'),'visible')
}
async function refresh(p){
  await p.invoke('Page.addScriptToEvaluateOnNewDocument',{source:'window.freshTitle=true'})
  await p.invoke('Page.reload')
  for(let i=0;i<150;i++){
    if(await p.evaluate('!!window.freshTitle&&document.readyState==="complete"&&!!document.querySelector("#panel")').catch(()=>false))return
    await sleep(30)
  }
  throw Error('Tab did not reopen')
}
const exported=async(p,id)=>{
  await click(p,id)
  return decode(await p.evaluate('blobs.at(-1).text()'))
}
async function screen(p,name){
  const data=(await p.invoke('Page.captureScreenshot',{format:'png'})).data
  await mkdir('freshness-proof',{recursive:true})
  await writeFile('freshness-proof/'+name+'.png',Buffer.from(data,'base64'))
}
const cases=['continue','blur','visibility','timer','import','empty','replace','healthy']
async function check(url,mobile,side,mode){
  const transport=url===file?'file':'http'
  const id=[transport,mobile?390:1360,side,mode].join('-')
  const profile=join(root,transport+'-shared'),opts={selector:'#panel',preload,mobile,offline:url===file}
  let durable
  console.log('BEGIN',id)
  await chrome(profile,async tab=>{
    const setupTab=await tab(url,opts)
    // Only clear the synthetic pair between completed cases, never at restart.
    await setupTab.evaluate(q(slots)+'.forEach(k=>localStorage.removeItem(k))')
    if(mode!=='empty')await setSlots(setupTab,values(side))
    await setupTab.evaluate('localStorage.setItem("probe","shared")')
    const a=await tab(url,opts)
    try{
      assert.equal(await a.evaluate('localStorage.getItem("probe")'),'shared')
      await a.evaluate('localStorage.removeItem("probe")')
      // Separate renderers can deliver storage notifications asynchronously.
      // Synchronize only the synthetic preflight, never an actual game write.
      let polls=0
      while(await setupTab.evaluate('localStorage.getItem("probe")')!==null){
        assert(++polls<=100,'Second page did not observe probe removal')
        await sleep(20)
      }
      if(polls)console.log('PROBE_SYNC',id,polls)
      assert.equal(await a.evaluate('typeof navigator.locks?.request'),'function')
      const active=['blur','timer','visibility'].includes(mode)
      if(mode==='replace'){await click(a,'replace');await click(a,'create')}
      if(mode==='import'){
        await a.evaluate(`(async()=>{const d=new DataTransfer(),i=document.querySelector('#import')
          d.items.add(new File([${q(replacement)}],'journey.json'));i.files=d.files;await i.onchange()})()`)
        assert.match(await a.evaluate(visible),/Use imported world/)
      }
      // The engine deliberately pauses hidden pages. Run the timer in the
      // foreground while the other page completes its real purchase in a menu.
      await foreground(a)
      if(active){await click(a,'resume');await a.evaluate('step(3)')}
      if(mode!=='timer'&&mode!=='blur'){
        await foreground(setupTab)
        await a.evaluate('drain()')
      }
      if(mode==='empty')await setSlots(setupTab,values(side))
      const b=setupTab
      await refresh(b)
      if(mode!=='healthy'){
        await click(b,'resume')
        await b.evaluate('document.querySelector("#journal").click();drain()')
        await click(b,'do-forge:2')
        await b.evaluate('dispatchEvent(new Event("blur"));drain()')
        await click(b,'close');await click(b,'menu');await click(b,'home')
      }
      const committed=await snapshot(b)
      if(mode!=='healthy')for(const raw of committed){
        const h=decode(JSON.parse(raw).world).heroes[0]
        assert.deepEqual([h.reinforcement,h.ore],[3,5])
      }
      const n=await a.evaluate('writes.length')
      if(mode==='timer')await a.evaluate('step(48);drain()')
      if(mode==='blur')await a.evaluate('dispatchEvent(new Event("blur"));drain()')
      await foreground(a)
      await a.evaluate('drain()')
      if(mode==='visibility')assert(await a.evaluate('focusLog.some(e=>e[0]==="visibilitychange"&&e[1]==="visible")'))
      if(mode==='continue'||mode==='healthy')await click(a,'resume')
      if(mode==='import')await click(a,'confirmImport')
      if(mode==='empty'||mode==='replace')await a.evaluate('document.querySelector("#creator").requestSubmit();drain()')
      if(mode==='healthy'){
        await a.evaluate('step(52);drain()')
        await click(a,'menu');await click(a,'home')
        assert.equal(state(await snapshot(a)).w.tick,52)
      }else if(active){
        assert.match(await a.evaluate(visible),/Export this journey/)
        if(side===0&&mode==='visibility')await screen(a,id)
        const lost=await exported(a,'export')
        assert.equal(lost.heroes[0].reinforcement,2)
        assert.equal(lost.tick,mode==='timer'?51:3)
        await click(a,'review')
        assert.deepEqual(await exported(a,'local'),state(committed).w)
      }else{
        const title=await a.evaluate(visible)
        assert.match(title,/changed/i)
        assert.match(title,/Reinforcement 3\/3/)
        assert.deepEqual(await exported(a,'copy'),state(committed).w)
      }
      await a.evaluate('dispatchEvent(new Event("blur"));drain()')
      durable=await snapshot(a)
      if(mode!=='healthy'){
        assert.equal(await a.evaluate('writes.length'),n)
        assert.deepEqual(durable,committed)
      }
      console.log('PAGES',q({id,...await a.evaluate('({writes,focusLog,grants})')}))
      await a.close()
      assert.deepEqual(await snapshot(setupTab),durable)
      // Allow a normal idle writeback interval before closing the profile.
      await sleep(5500)
      await setupTab.close()
    }catch(e){
      console.error(id,await a.evaluate('({writes,focusLog,grants,text:document.body.innerText.slice(-600)})'))
      await screen(a,'failure-'+id)
      throw e
    }
  })
  await chrome(profile,async tab=>{
    const t=await tab(url,opts)
    const fresh=await snapshot(t)
    assert.deepEqual(fresh.map(sha),durable.map(sha))
    assert.deepEqual(await exported(t,'copy'),state(durable).w)
    assert.equal(await t.evaluate('writes.length'),0)
    console.log('RESTART',q({id,hashes:fresh.map(sha),rev:state(fresh).rev,world:sha(q(state(fresh).w))}))
    await t.close()
  })
}
async function race(url,first){
  const transport=url===file?'file':'http'
  await chrome(join(root,transport+first),async tab=>{
    const opts={selector:'#panel',preload,offline:url===file}
    const holder=await tab(url,opts)
    await setSlots(holder,values(first))
    const tabs=[await tab(url,opts),await tab(url,opts)]
    const hold=()=>holder.evaluate(`new Promise(done=>{navigator.locks.request('wob.classic',()=>new Promise(stop=>{window.unlock=stop;done(1)}))})`)
    await hold()
    for(const [i,p] of tabs.entries()){
      await foreground(p)
      await p.evaluate("press('resume')")
      for(let j=0;j<80&&!await p.evaluate('grants.length');j++)await sleep(20)
      assert.equal(await p.evaluate('grants[0][0]'),false)
      assert.equal(await p.evaluate('writes.length'),0)
      await p.evaluate('step('+(i+4)+')')
    }
    await sleep(100)
    await holder.evaluate('unlock();drain()')
    const win=tabs[first],lose=tabs[1-first]
    // Submit both saves in the same turn. Browser scheduling may pick either.
    await Promise.all([win,lose].map(p=>p.evaluate('dispatchEvent(new Event("blur"));drain()')))
    const counts=await Promise.all(tabs.map(p=>p.evaluate('writes.length')))
    assert.equal(counts[0]+counts[1],1)
    const index=counts.indexOf(1),other=tabs[1-index]
    await other.evaluate('dispatchEvent(new Event("blur"));drain()')
    assert.equal(await other.evaluate('writes.length'),0)
    console.log('RACE_INPUT',q(await Promise.all(tabs.map(t=>t.evaluate('({writes,grants,focusLog})')))))
    assert.equal((await exported(other,'export')).tick,5-index)
    assert.equal(state(await snapshot(holder)).w.tick,4+index)
    console.log('BARRIER',q({transport,first,index,counts}))
    await tabs[index].close()
    await sleep(150)
    await other.close()
    // A completed write with a failed acknowledgment cannot beat a later commit.
    const page=await tab(url,opts)
    await page.evaluate(`(()=>{
      const set=Storage.prototype.setItem
      Storage.prototype.setItem=function(k,v){
        set.call(this,k,v);Storage.prototype.setItem=set;throw Error("simulated acknowledgment loss")
      }
      press('resume');return drain()
    })()`)
    assert.match(await page.evaluate('document.querySelector("#saved").textContent'),/Unsaved/)
    await setSlots(holder,[packet(40,replacement),packet(41,replacement)])
    await page.evaluate('dispatchEvent(new Event("blur"));drain()')
    assert.equal(await page.evaluate('writes.length'),1)
    assert.equal((await exported(page,'export')).heroes[0].reinforcement,2)
    assert.equal(state(await snapshot(holder)).rev,41)
    await page.close()
    // A new journey supersedes a queued operation within the same task.
    const p=await tab(url,opts)
    await p.evaluate(`(async()=>{
      press('resume')
      const picker=document.querySelector('#import')
      Object.defineProperty(picker,'files',{value:[{size:1,text:async()=>${q(before)}}]})
      await picker.onchange();press('confirmImport');await drain()
    })()`)
    // If the superseded request still held its grant the replacement must be
    // visibly unsaved and the pair untouched. Exercise a fresh explicit request.
    const queued=await p.evaluate('({writes,grants,label:document.querySelector("#saved").innerText})')
    console.log('SUPERSEDE',q(queued))
    if(!queued.writes.length){
      assert.equal(queued.grants.at(-1)[0],false)
      assert.match(queued.label,/Unsaved/)
      assert.equal(state(await snapshot(p)).rev,41)
      await click(p,'menu')
    }
    assert.equal(await p.evaluate('writes.length'),1)
    assert.equal(state(await snapshot(p)).rev,42)
    assert.equal(state(await snapshot(p)).w.heroes[0].reinforcement,2)
    const nav=await p.invoke('Page.getNavigationHistory')
    await p.invoke('Page.navigate',{url:'about:blank'})
    await sleep(350)
    await setSlots(holder,[packet(60,replacement),packet(61,replacement)])
    await p.invoke('Page.navigateToHistoryEntry',{entryId:nav.entries[nav.currentIndex].id})
    for(let i=0;i<100;i++){
      if(await p.evaluate('!!document.querySelector("#saved")').catch(()=>false))break
      await sleep(25)
    }
    assert(await p.evaluate('!!document.querySelector("#saved")'))
    await p.evaluate('dispatchEvent(new Event("blur"));drain()')
    assert.equal(state(await snapshot(holder)).rev,61)
    console.log('HISTORY',transport,first,await p.evaluate('focusLog.filter(e=>e[0]==="pageshow")'))
    await p.close();await holder.close()
  })
}
// Drive the actual pause controls. Inspect what the player sees before and after
// Chrome delivers a grant, including the no-Web-Locks path on a fresh page.
async function pause(p,button){
  if(button){
    const pos=await p.evaluate(`(()=>{
      const b=document.querySelector('#menuButton')
      b.scrollIntoView({block:'center'})
      const r=b.getBoundingClientRect()
      return {x:r.x+r.width/2,y:r.y+r.height/2}
    })()`)
    for(const type of ['mousePressed','mouseReleased'])
      await p.invoke('Input.dispatchMouseEvent',{type,...pos,button:'left',clickCount:1})
  }else for(const type of ['rawKeyDown','keyUp'])
    await p.invoke('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
}
async function receipt(p,id,status,conflict=false){
  const view=await p.evaluate(`(()=>{
    const d=document.querySelector('#modal[open]')
    if(!d)throw Error('No visible dialog')
    const read=el=>{
      if(!el?.checkVisibility({visibilityProperty:true,opacityProperty:true}))throw Error('Hidden control')
      el.scrollIntoView({block:'center'})
      const r=el.getBoundingClientRect()
      if(!r.width||!r.height||r.bottom<=0||r.top>=innerHeight)throw Error('Outside viewport')
      return el.innerText
    }
    const label=d.querySelector('#receipt[role=status]')
    return {hud:read(document.querySelector('#saved')),title:read(d.querySelector('h2')),
      export:read(d.querySelector('[data-act=export]:enabled')),receipt:label&&read(label)}
  })()`)
  assert.equal(view.hud,status)
  assert.equal(view.title,conflict?'Local saving stopped':'Paused')
  assert.match(view.export,/Export/i)
  assert.equal(view.receipt,conflict?null:status)
  await screen(p,id)
  return view
}
const wallet=w=>[w.tick,w.heroes[0].reinforcement,w.heroes[0].ore]
async function shared(p,expected){
  for(let i=0;i<100;i++){
    if(q(await snapshot(p))===q(expected))return
    await sleep(20)
  }
  assert.deepEqual((await snapshot(p)).map(sha),expected.map(sha))
}
async function menuCase(profile,mobile,side,mode){
  const delayed=mode==='denied'||mode.startsWith('delayed')
  const conflict=mode.endsWith('conflict'),healthy=mode.endsWith('healthy')
  const id=['menu',mobile?390:1360,side?'button':'escape',mode].join('-')
  const opts={selector:'#panel',mobile,offline:true,preload:
    (delayed?'':'Object.defineProperty(navigator,"locks",{value:undefined});')+preload}
  let durable
  console.log('BEGIN',id)
  await chrome(profile,async tab=>{
    const b=await tab(file,opts)
    await setSlots(b,values(side))
    const a=await tab(file,opts)
    try{
      await foreground(a)
      assert.equal(await a.evaluate('typeof navigator.locks?.request'),delayed?'function':'undefined')
      await click(a,'resume')
      await a.evaluate('step(17)')
      assert.equal(await a.evaluate('document.querySelector("#saved").textContent'),'Saved locally')
      await shared(b,await snapshot(a))
      if(conflict){
        await refresh(b)
        await click(b,'resume')
        await b.evaluate('document.querySelector("#journal").click();drain()')
        await click(b,'do-forge:2')
        for(const event of ['blur','pagehide'])await b.evaluate('dispatchEvent(new Event('+q(event)+'));drain()')
        for(const raw of await snapshot(b))assert.deepEqual(wallet(decode(JSON.parse(raw).world)),[0,3,5])
        await click(b,'close');await click(b,'menu');await click(b,'home')
      }
      const base=await snapshot(b),rev=state(base).rev,n=await a.evaluate('writes.length')
      await shared(a,base)
      if(mode.endsWith('quota')||mode==='read')await a.evaluate(`(()=>{
        const proto=Storage.prototype,k=${q(mode==='read'?'getItem':'setItem')},origin=proto[k]
        proto[k]=function(key,...args){
          if(key===${q(slots[0])}||k==='setItem'&&key===${q(slots[1])})
            throw new DOMException('Test interruption',k==='getItem'?'SecurityError':'QuotaExceededError')
          return origin.call(this,key,...args)
        }
        window.recover=()=>{proto[k]=origin}
      })()`)
      if(mode==='denied')await b.evaluate(`new Promise(done=>{
        navigator.locks.request('wob.classic',()=>new Promise(stop=>{window.unlock=stop;done(true)}))
      })`)
      if(delayed)await a.evaluate(`(()=>{
        const request=navigator.locks.request
        let start
        window.ready=new Promise(r=>start=r)
        const gate=new Promise(r=>window.release=r)
        navigator.locks.request=(k,o,run)=>request(k,o,async lock=>{
          start(!!lock);await gate;return run(lock)
        })
        window.unpark=()=>{navigator.locks.request=request;release()}
      })()`)
      await pause(a,side)
      let pending
      if(delayed){
        assert.equal(await a.evaluate('ready'),mode!=='denied')
        pending=await receipt(a,id+'-pending','Saving…')
        assert.equal(await a.evaluate('writes.length'),n)
        if(mode==='denied')await b.evaluate('unlock();drain()')
        await a.evaluate('unpark();drain()')
      }
      const final=await receipt(a,id,healthy?'Saved locally':conflict?'Unsaved · Save changed':'Unsaved · Export',conflict)
      await a.evaluate('window.recover?.()')
      const after=await snapshot(a),writes=await a.evaluate('writes.length')-n
      assert.equal(writes,Number(healthy))
      assert.equal(state(after).rev,rev+writes)
      if(healthy)assert.deepEqual(wallet(state(after).w),[17,2,8])
      else assert.deepEqual(after,base)
      const live=await exported(a,'export')
      assert.deepEqual(wallet(live),[17,2,8])
      if(conflict){
        await click(a,'close')
        await pause(a,!side)
        await receipt(a,id+'-blocked','Unsaved · Export only')
        assert.deepEqual(await exported(a,'export'),live)
        await click(a,'review')
        assert.deepEqual(await exported(a,'local'),state(base).w)
        for(const event of ['blur','pagehide'])await a.evaluate('dispatchEvent(new Event('+q(event)+'));drain()')
        assert.deepEqual(await snapshot(a),base)
      }else if(healthy){
        // Leave via review so closing the process cannot trigger another save.
        await click(a,'review');await click(a,'discard')
      }else await click(a,'home') // one explicit retry after lifting the failure
      durable=await snapshot(a)
      assert.equal(await a.evaluate('writes.length'),n+Number(!conflict))
      assert.equal(state(durable).rev,rev+Number(!conflict))
      assert.deepEqual(state(durable).w,conflict?state(base).w:live)
      await shared(b,durable)
      console.log('R1_MENU',q({id,pending,final,writes,rev,live:wallet(live),before:base.map(sha),after:after.map(sha),durable:durable.map(sha)}))
      await a.close()
      await sleep(5500)
      assert.deepEqual(await snapshot(b),durable)
      await b.close()
    }catch(e){
      console.error(id,await a.evaluate('({writes,grants,text:document.body.innerText.slice(-600)})').catch(()=>null))
      await screen(a,'failure-'+id).catch(()=>{})
      throw e
    }
  })
  await chrome(profile,async tab=>{
    const t=await tab(file,opts),fresh=await snapshot(t)
    assert.deepEqual(fresh.map(sha),durable.map(sha))
    assert.deepEqual(await exported(t,'copy'),state(durable).w)
    assert.equal(await t.evaluate('writes.length'),0)
    console.log('R1_REOPEN',q({id,hashes:fresh.map(sha),rev:state(fresh).rev,wallet:wallet(state(fresh).w)}))
    await t.close()
  })
}
async function hostedMenu(){
  const host=room()
  host.server.listen(0,'127.0.0.1')
  await once(host.server,'listening')
  const timer=setInterval(host.step,100)
  try{
    await chrome(join(root,'shared-menu'),async tab=>{
      for(const mobile of [false,true]){
        const url='http://127.0.0.1:'+host.server.address().port+'/#'+host.seats[Number(mobile)].token
        const p=await tab(url,{mobile,selector:'#menuButton',preload})
        await foreground(p)
        for(let i=0;i<200&&!await p.evaluate('document.querySelector("#saved").textContent.startsWith("Hosted")');i++)await sleep(40)
        assert.match(await p.evaluate('document.querySelector("#saved").innerText'),/^Hosted/)
        for(const button of [false,true]){
          await pause(p,button)
          assert.match(await p.evaluate('document.querySelector("dialog[open]").innerText'),/The host manages saves/)
          assert(!await p.evaluate('!!document.querySelector("#receipt,dialog [data-act=export]")'))
          await screen(p,'menu-shared-'+Number(mobile)+'-'+Number(button))
          await click(p,'close')
        }
        assert.deepEqual(await p.evaluate('[writes.length,grants.length]'),[0,0])
        console.log('R1_HOSTED',mobile?'mobile':'desktop','Escape and button')
        await p.close()
      }
    })
  }finally{clearInterval(timer);host.server.close()}
}
try{
  if(process.argv.includes('--menu')){
    await hostedMenu()
    for(const mobile of [false,true]){
      const profile=join(root,'receipts-'+mobile)
      await chrome(profile,async tab=>{
        const t=await tab(file,{selector:'#panel',offline:true})
        assert.deepEqual(await snapshot(t),[null,null])
        await sleep(1500)
      })
      for(const side of [0,1])for(const mode of ['healthy','conflict','read','quota',
          'denied','delayed-healthy','delayed-conflict','delayed-quota'])
        await menuCase(profile,mobile,side,mode)
    }
  }else for(const url of [file,loop]){
    for(const side of [0,1])await race(url,side)
    // Start with a pre-existing profile. No controls or world are written here.
    await chrome(join(root,(url===file?'file':'http')+'-shared'),async tab=>{
      const t=await tab(url,{selector:'#panel',offline:url===file})
      assert.deepEqual(await snapshot(t),[null,null])
      await sleep(1500)
    })
    for(const mobile of [true,false])for(const side of [0,1])for(const mode of cases)await check(url,mobile,side,mode)
  }
}finally{
  http.close()
  await rm(root,{recursive:true,force:true,maxRetries:4})
}
