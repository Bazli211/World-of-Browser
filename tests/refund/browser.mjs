// Control frame timestamps only. Use the actual standalone, file chooser,
// download, IndexedDB, takeover and cold restart paths. No engine injection.
import assert from 'node:assert/strict'
import {chrome} from '../large/chrome.mjs'
import {engine,fixture,advance,hash,spells} from './stage.mjs'
import {mkdtemp,rm,readFile,readdir,writeFile,mkdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {createServer} from 'node:http'
import {once} from 'node:events'
const m=await engine(),root=await mkdtemp(join(tmpdir(),'refund-'))
const url=pathToFileURL(resolve('Standard.html')).href
await mkdir('refund-report',{recursive:true})
const preload=`
window.confirm=()=>true
let frame,now=0
window.requestAnimationFrame=fn=>{frame=fn;return 1}
window.step=n=>{while(n-->0)frame(now+=100)}
window.clickOn=q=>document.querySelector(q).click()
window.act=id=>clickOn('[data-act="'+id+'"]')
window.checkpoints=()=>new Promise((ok,no)=>{
 const req=indexedDB.open('wob-runes-v1')
 req.onerror=()=>no(req.error)
 req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('records'),store=tx.objectStore('records')
   const keys=store.getAllKeys(),data=store.getAll()
   tx.oncomplete=()=>{
     db.close()
     const generations=keys.result.flatMap((k,i)=>k.includes('/root/')?[JSON.parse(data.result[i]).manifest.tick]:[])
     ok({generations,slots:keys.result.filter(k=>k.startsWith('@id/')).length,bytes:data.result.join('').length})
   }
 }
})
`
async function until(t,exp){
  for(let i=0;i<400;i++){
    if(await t.evaluate('Boolean('+exp+')'))return
    await wait(40)
  }
  throw Error(exp+' · '+await t.evaluate('document.body.innerText.slice(-550)'))
}
async function open(tab,mobile=false,origin=url){
  const t=await tab(origin,{selector:'#creator',preload,mobile,offline:origin===url})
  await t.evaluate('step(1);clickOn("#strict")')
  return t
}
const saved=(t,tick)=>until(t,'document.querySelector("#title").hidden&&document.querySelector("#saved").textContent.startsWith("Saved · '+tick+'")')
async function load(t,file,tick){
  const {root}=await t.invoke('DOM.getDocument')
  const {nodeId}=await t.invoke('DOM.querySelector',{nodeId:root.nodeId,selector:'#import'})
  await t.invoke('DOM.setFileInputFiles',{nodeId,files:[file]})
  await saved(t,tick)
}
async function resume(t,tick){
  await t.evaluate('act("worlds")')
  await until(t,'document.querySelector("[data-act^=world-]")')
  assert.match(await t.evaluate('document.querySelector("[data-act^=world-]").textContent'),new RegExp('Tick '+tick))
  await t.evaluate('clickOn("[data-act^=world-]")')
  await saved(t,tick)
}
async function pause(t,n,tick){
  await t.evaluate('step('+n+');clickOn("#menuButton")')
  await saved(t,tick)
  await until(t,'document.querySelector("#checkpoint")?.innerText.includes("Saved · '+tick+'")')
}
async function download(t,call,expected){
  const dl=await mkdtemp(join(root,'download-'))
  await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dl})
  await t.evaluate('act("export")')
  for(let i=0;i<200;i++){
    await wait(40)
    const f=(await readdir(dl)).find(f=>f.endsWith('.wob.json'))
    if(!f)continue
    const file=join(dl,f),raw=await readFile(file,'utf8')
    assert.equal(hash(raw),hash(expected))
    await m.decode(raw)
    return file
  }
  throw Error('No download')
}
async function journey(spell,cut,mobile){
  const label=spell+'-'+cut+'-'+(mobile?'mobile':'desktop')
  const profile=join(root,label),source=join(root,label+'.json')
  const w=await fixture(m,spell)
  await writeFile(source,await m.encode(w))
  const expected=await m.encode(advance(m,w,cut))
  const row=structuredClone(w.heroes[0]),pending=row.soul.pending
  const end=await m.encode(advance(m,w,32))
  const report={label,cut,channel:row.soul.channel,receipt:pending?.latePulse,exportHash:hash(expected),endHash:hash(end)}
  let copy
  await chrome(profile,async(tab,call)=>{
    const t=await open(tab,mobile)
    await t.evaluate('localStorage.setItem("wob.classic.control","untouched")')
    await load(t,source,23)
    await pause(t,cut-23,cut)
    report.ui=await t.evaluate('document.querySelector("#checkpoint").innerText')
    report.before=await t.evaluate('checkpoints()')
    assert(report.before.generations.includes(cut))
    copy=await download(t,call,expected)
    const {data}=await t.invoke('Page.captureScreenshot',{format:'png'})
    await writeFile('refund-report/'+label+'.png',Buffer.from(data,'base64'))
  })
  await chrome(profile,async(tab,call)=>{
    for(const imported of [false,true]){
      const t=await open(tab,mobile)
      if(imported)await load(t,copy,cut)
      else await resume(t,cut)
      await pause(t,0,cut)
      await download(t,call,expected)
      for(const step of [27,32]){
        await t.evaluate('clickOn("dialog .x")')
        await pause(t,step-(step===27?cut:27),step)
        await download(t,call,step===32?end:await m.encode(await fixture(m,spell,27)))
      }
      const state=await t.evaluate('checkpoints()')
      assert.equal(state.slots,imported?2:1)
      assert.equal(await t.evaluate('localStorage.getItem("wob.classic.control")'),'untouched')
      report[imported?'import':'resume']=state
      await t.close()
    }
  })
  console.log('JOURNEY',JSON.stringify(report))
}
async function race(){
  const source=join(root,'race.json'),w=await fixture(m)
  await writeFile(source,await m.encode(w))
  await chrome(join(root,'race'),async(tab,call)=>{
    const a=await open(tab)
    await load(a,source,23)
    // Suspend the next Web Crypto result so ownership can change before publication.
    await a.evaluate(`const hash=crypto.subtle.digest.bind(crypto.subtle)
      let hold=new Promise(r=>window.release=r)
      crypto.subtle.digest=async(...args)=>{const value=await hash(...args);await hold;return value}
      step(1);clickOn('#menuButton');act('retrySave')`)
    await until(a,'document.querySelector("#checkpoint").textContent==="Saving · 24"')
    const b=await open(tab)
    await resume(b,23)
    await a.evaluate('release()')
    await until(a,'document.querySelector("#checkpoint").textContent.startsWith("Unsaved")')
    await download(a,call,await m.encode(advance(m,w,24)))
    await pause(b,3,26)
    await download(b,call,await m.encode(advance(m,w,26)))
    console.log('TAKEOVER',await b.evaluate('checkpoints()'))
  })
}
async function quota(){
  const source=join(root,'limited.json'),w=await fixture(m,'brand')
  await writeFile(source,await m.encode(w))
  const body=await readFile('Standard.html')
  const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(body)})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  try{
    await chrome(join(root,'quota'),async(tab,call)=>{
      const t=await open(tab,false,origin)
      await load(t,source,23)
      const before=await t.evaluate('checkpoints()')
      await t.invoke('Storage.overrideQuotaForOrigin',{origin,quotaSize:1})
      const {quota,overrideActive}=await t.invoke('Storage.getUsageAndQuota',{origin})
      assert(overrideActive&&quota===1)
      await wait(35000)
      await t.evaluate('step(1);clickOn("#menuButton")')
      await until(t,'document.querySelector("#checkpoint")?.textContent.startsWith("Unsaved")')
      const refused=await t.evaluate('checkpoints()')
      assert.deepEqual(refused.generations,before.generations)
      await download(t,call,await m.encode(advance(m,w,24)))
      await t.invoke('Storage.overrideQuotaForOrigin',{origin,quotaSize:10000000})
      await t.evaluate('act("retrySave")')
      await saved(t,24)
      const retried=await t.evaluate('checkpoints()')
      assert(retried.generations.includes(24))
      console.log('QUOTA',JSON.stringify({before,quota,refused,retried}))
    })
  }finally{server.close()}
}
async function career(race){
  const {story}=await import('../survival/story.mjs')
  const {frames,cuts}=await story(race)
  for(const [phase,tick] of cuts){
    const raw=frames.get(tick),label='career-'+race+'-'+tick
    const profile=join(root,label),source=join(root,label+'.json')
    const copy=await m.decode(raw)
    m.tick(copy)
    const next=await m.encode(copy)
    await writeFile(source,raw)
    let file
    await chrome(profile,async(tab,call)=>{
      const t=await open(tab,!!race)
      await load(t,source,tick)
      await pause(t,0,tick)
      file=await download(t,call,raw)
    })
    await chrome(profile,async(tab,call)=>{
      for(const portable of [false,true]){
        const t=await open(tab,!!race)
        if(portable)await load(t,file,tick)
        else await resume(t,tick)
        await pause(t,1,tick+1)
        await download(t,call,next)
        await t.close()
      }
    })
    console.log('WORKSHOP',JSON.stringify({race,phase,tick,restartAndImport:hash(next)}))
  }
}
try{
  for(const race of [0,1])await career(race)
  for(const spell of spells)for(const mobile of [false,true])for(const cut of [24,25,26,23,27])await journey(spell,cut,mobile)
  await race()
  await quota()
}finally{await rm(root,{recursive:true,force:true})}
