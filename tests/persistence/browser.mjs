// Disposable Chrome processes only. A private DevTools pipe lets us close a
// particular tab between transactions and verify true same-profile restarts.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'
import {build} from '../../tools/persistence/build.mjs'
import {cleanupBrowser} from './browser-cleanup.mjs'
import {control,recovery} from './browser-recovery.mjs'
import {decode} from '../../src/persistence/codec.ts'
import expected from './frozen/expected.json' with {type:'json'}

async function chrome(profile,run){
  const child=spawn(process.env.CHROME_BIN||'google-chrome',[
    '--headless','--disable-gpu','--no-first-run','--no-default-browser-check',
    '--disable-background-networking','--disable-background-timer-throttling',
    '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',
    '--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'
  ],{stdio:['ignore','ignore','pipe','pipe','pipe']})
  let log='',buffer='',seq=0,ended=false
  const requests=new Map()
  child.stderr.setEncoding('utf8').on('data',part=>log=(log+part).slice(-2400))
  function stop(reason){
    ended=true
    for(const req of [...requests.values()])req(null,reason)
  }
  const closed=new Promise(resolve=>child.once('close',code=>{stop(Error('Chrome exited '+code+' '+log));resolve(code)}))
  child.on('error',stop)
  const send=child.stdio[3],receive=child.stdio[4]
  send.on('error',stop)
  receive.on('error',stop)
  receive.setEncoding('utf8').on('data',part=>{
    buffer+=part
    let end
    while((end=buffer.indexOf('\0'))>=0){
      const msg=JSON.parse(buffer.slice(0,end))
      buffer=buffer.slice(end+1)
      requests.get(msg.id)?.(msg.result,msg.error&&Error(JSON.stringify(msg.error)))
    }
  })
  function call(method,params={},sessionId){
    return new Promise((resolve,reject)=>{
      if(ended)throw Error('Chrome closed. '+log)
      const id=++seq
      const timeout=setTimeout(()=>finish(null,Error('Timeout '+method+' '+log)),60000)
      function finish(result,err){
        clearTimeout(timeout)
        requests.delete(id)
        if(err)reject(err)
        else resolve(result)
      }
      requests.set(id,finish)
      send.write(JSON.stringify({id,sessionId,method,params})+'\0')
    })
  }
  async function tab(url,{blocked=false,mobile=false}={}){
    const {targetId}=await call('Target.createTarget',{url:'about:blank'})
    const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true})
    const invoke=(method,params)=>call(method,params,sessionId)
    if(mobile)await invoke('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
    await invoke('Page.enable')
    if(blocked)await invoke('Page.addScriptToEvaluateOnNewDocument',{source:
      "Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('Storage disabled','SecurityError')}})"})
    const {errorText}=await invoke('Page.navigate',{url})
    assert.ok(!errorText,errorText)
    async function evaluate(expression){
      const {result,exceptionDetails}=await invoke('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true})
      if(exceptionDetails)throw Error(exceptionDetails.exception?.description||exceptionDetails.text)
      return result.value
    }
    const start=Date.now()
    while(true){
      try{
        if(await evaluate("document.readyState==='complete' && typeof modules==='object' && !!modules['persistence/harness']"))break
      }catch(err){if(!/context|navigat/i.test(String(err)))throw err}
      if(Date.now()-start>12000)throw Error('Harness did not load. '+await evaluate('location.href')+' '+log)
      await sleep(30)
    }
    const run=(fn,...args)=>evaluate('('+fn.toString()+')(('+helpers.toString()+')(),...'+JSON.stringify(args)+')')
    await run(async({ready,check})=>{
      await ready
      check(document.documentElement.scrollWidth<=innerWidth+1,'Horizontal overflow')
    })
    async function choose(path){
      const {root}=await invoke('DOM.getDocument')
      const {nodeId}=await invoke('DOM.querySelector',{nodeId:root.nodeId,selector:'#data'})
      await invoke('DOM.setFileInputFiles',{nodeId,files:[path]})
    }
    return {run,choose,invoke,close:()=>call('Target.closeTarget',{targetId})}
  }
  try{
    const {product}=await call('Browser.getVersion')
    console.log('E5 process',child.pid,product)
    await run(tab,call)
  }finally{
    const watchdog=setTimeout(()=>child.kill('SIGKILL'),10000)
    try{
      await call('Browser.close').catch(()=>{})
      await closed
    }finally{clearTimeout(watchdog)}
  }
}

// Functions passed to tab.run execute in the page, with no Node dependencies.
function helpers(){
  const {ready,demo}=modules['persistence/harness']
  const {encode,decode,digest}=modules['persistence/codec']
  const {openVault}=modules['persistence/vault']
  const {tick}=modules.engine
  const el=id=>document.getElementById(id)
  const text=id=>el(id).textContent
  const check=(ok,msg)=>{if(!ok)throw Error(msg+' · '+text('mode')+' · '+text('condition')+' · '+text('message'))}
  const click=id=>{check(el(id)&&!el(id).disabled,'Unavailable '+id);el(id).click()}
  async function until(test,message){
    const start=performance.now()
    while(!test()){
      check(performance.now()-start<12000,'Timeout '+message)
      await new Promise(resolve=>setTimeout(resolve,25))
    }
  }
  return {ready,demo,encode,decode,digest,openVault,tick,el,text,check,click,until}
}

async function exercise(tab,call,url,dir){
  const a=await tab(url)
  const file=join(dir,'expedition-216.json')
  await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dir})
  const original=await a.run(async({el,text,check,click,until,openVault})=>{
    check(text('mode')==='IndexedDB ready','No durable storage')
    const v=await openVault()
    check(!await v.selected(),'Expected fresh profile')
    click('demo')
    await until(()=>el('review').open,'demo preview')
    check(text('preview').includes('Tick 200')&&text('preview').includes('Classic')&&text('preview').includes('wob.frontier'),'Missing preview')
    click('cancel')
    await until(()=>!el('demo').disabled,'cancel')
    check(!await v.selected(),'Cancelled preview selected')
    click('demo')
    await until(()=>el('review').open,'demo')
    click('confirm')
    await until(()=>text('saved')==='200','verified demo')
    check(text('journey').includes('Ember Reach')&&text('journey').includes('Basin'),'Lost journey')
    for(let i=0;i<16;i++)click('step')
    await until(()=>text('saved')==='216'&&text('condition')==='Verified','event autosave')
    const id=await v.selected()
    check((await v.read(id)).world.heroes[0].regionId==='wob.frontier:basin','Delayed arrival')
    click('export')
    return id
  })
  for(let i=0;i<200&&!existsSync(file);i++)await sleep(50)
  assert.equal((await decode(readFileSync(file,'utf8'))).tick,216)
  const damaged=join(dir,'truncated.json')
  writeFileSync(damaged,readFileSync(file).subarray(0,1000))
  await a.choose(damaged)
  await a.run(async({check,until,text,openVault},id)=>{
    await until(()=>text('message').includes('Cannot open'),'refuse damaged import')
    check(await (await openVault()).selected()===id,'Bad import selected')
  },original)
  await a.choose(file)
  const copy=await a.run(async({el,text,check,click,until,openVault},id)=>{
    await until(()=>el('review').open,'import preview')
    click('confirm')
    await until(()=>text('instance')!==id&&text('serial')==='1','forked import')
    const v=await openVault(),other=await v.selected()
    check(id!==other&&(await v.read(id)).raw===(await v.read(other)).raw,'Import differs')
    return other
  },original)
  const b=await tab(url,{mobile:true})
  await b.run(async({check,text,click,until},id)=>{
    check(text('instance')===id&&text('mode')==='Read only','Tab did not reopen read-only')
    click('take')
    await until(()=>text('mode').includes('Writer'),'takeover')
  },copy)
  await a.run(async({check,text,click,until,openVault},id)=>{
    click('step');click('save')
    await until(()=>text('condition')==='Save failed','revoke old tab')
    check((await (await openVault()).read(id)).tick===216,'Stale tab overwrote new writer')
  },copy)
  await b.run(async({check,text,click,until,openVault},id)=>{
    click('step');click('save')
    await until(()=>text('saved')==='217'&&text('condition')==='Verified','new writer')
    const v=await openVault()
    check((await v.read(id)).tick===217,'New writer did not publish')
    // Delete the changed body only. Both root records remain intact.
    const db=new modules['persistence/database'].IndexedStore('wob-generated')
    await db.run(id+'/',true,m=>{
      const roots=[0,1].map(i=>JSON.parse(m.get(id+'/root/'+i))).sort((a,b)=>b.serial-a.serial)
      const ref=roots[0].refs.find(k=>!roots[1].refs.includes(k))
      check(ref&&m.delete(ref),'Could not remove latest changed body')
    })
    db.close()
    const recovered=await v.read(id)
    check(recovered.source==='fallback'&&recovered.tick===216,'Failed fallback')
  },copy)
  const c=await tab(url)
  await c.run(({text,check})=>check(text('source')==='Recovered previous copy'&&text('clock')==='216','Recovery not visible'))
  await c.close();await b.close()
  for(const phase of ['publish:before','publish:after']){
    const stalled=await tab(url)
    await stalled.run(async({openVault,tick,until,check},id,phase)=>{
      let held=false,reason
      const v=await openVault('wob-generated',async name=>{
        if(name===phase){held=true;await new Promise(()=>{})}
      })
      const session=await v.takeover(id)
      tick(session.world)
      session.save(session.world).catch(err=>{reason=String(err)})
      await until(()=>held||reason,'interruption point')
      check(held,'Save did not reach '+phase+' '+reason)
    },original,phase)
    await stalled.close()
    const recovered=await a.run(async({openVault},id)=>(await (await openVault()).read(id)).tick,original)
    assert.equal(recovered,phase==='publish:before'?216:217)
  }
  const portable=await tab(url,{blocked:true})
  await portable.choose(file)
  await portable.run(async({el,text,click,until,check})=>{
    check(text('mode')==='Portable only'||text('mode')==='Loading…','Unavailable storage unidentified')
    await until(()=>el('review').open,'portable preview')
    click('confirm')
    await until(()=>text('clock')==='216','portable import')
    click('step')
    check(text('condition')==='Unsaved'&&!el('export').disabled&&el('save').disabled,'No portable fallback')
  })
  await portable.close();await a.close()
  console.log('PASS E5 · download → file input · cancel and truncate · mobile takeover · stale tab · missing body fallback · tab close before/after flip · storage disabled')
}

// Keep one timer alive throughout each async operation. The largest observed
// main-thread gap includes scheduling jitter, separate from the synchronous
// part of session.save and the total time to durable readback.
async function profileWorld({openVault,demo,encode,tick,check},size){
  const v=await openVault('wob-profile')
  const session=await (await v.preview(await encode(demo(1,0,size)))).confirm()
  tick(session.world)
  async function sample(action){
    const start=performance.now()
    let last=start,gap=0
    const beat=()=>{const now=performance.now();gap=Math.max(gap,now-last);last=now}
    const timer=setInterval(beat,5)
    try{
      const work=action(),captured=performance.now()
      const value=await work
      beat()
      return {value,sync:captured-start,total:last-start,gap}
    }finally{clearInterval(timer)}
  }
  const save=await sample(()=>session.save(session.world))
  const ctl=new AbortController()
  let cancelled=false,progress=0
  try{
    await v.read(session.id,{signal:ctl.signal,progress:()=>ctl.abort()})
  }catch(e){cancelled=e.name==='AbortError'}
  check(cancelled,'Cancelled reconstruction was exposed')
  const restore=await sample(()=>v.read(session.id,{progress:()=>progress++}))
  const resumed=restore.value.world
  check(resumed.tick===1&&progress>=2,'Missing progress or advanced clock')
  const start=performance.now()
  tick(resumed)
  const firstMs=performance.now()-start
  v.close()
  return {size,captureMs:save.sync,saveMs:save.total,saveGapMs:save.gap,restoreMs:restore.total,
    restoreGapMs:restore.gap,firstMs,progress,overTick:Math.max(save.sync,save.gap,restore.gap,firstMs)>=100}
}

async function seed({demo,encode,openVault,tick,check},refs){
  const v=await openVault(),rows=[]
  for(const {seed,at} of refs){
    const live=demo(seed,at)
    check(live.heroes[0].journey==='wob.frontier:basin','No journey for '+seed)
    const session=await (await v.preview(await encode(live))).confirm()
    const start=performance.now(),save=session.save(session.world),captured=performance.now()
    tick(session.world)
    const receipt=await save,end=performance.now()
    check(receipt.tick===at&&receipt.serial===2&&receipt.writes===0,'Wrong equal-tick publication')
    rows.push({seed,id:session.id,captureMs:captured-start,saveMs:end-start})
  }
  v.close()
  return rows
}

async function replay({openVault,digest,tick,check},id,ref){
  const canon=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
  const v=await openVault(),start=performance.now(),loaded=await v.read(id),w=loaded.world
  const restoreMs=performance.now()-start
  check(loaded.serial===2&&loaded.source==='latest'&&w.tick===ref.at,'Unexpected restart')
  // The frozen digest predates the one-to-one rank and schema migration.
  function reference(){
    check(w.v===4&&w.heroes.every(h=>[0,1,2,3].includes(h.reinforcement)&&!('blade' in h)),'Invalid rank')
    return canon({...w,v:3,heroes:w.heroes.map(({reinforcement,...h})=>({...h,blade:reinforcement}))})
  }
  let trace=reference()+'\n',entry,firstMs
  for(let i=0;i<ref.steps;i++){
    const stamp=performance.now(),fx=tick(w)
    firstMs??=performance.now()-stamp
    if(w.heroes[0].regionId==='wob.frontier:basin')entry??=w.tick
    trace+=canon(fx)+'\n'+reference()+'\n'
  }
  const sha256=await digest(trace)
  check(entry===ref.entry&&sha256===ref.sha256,'Unexpected replay seed '+ref.seed+' entry '+entry+' digest '+sha256)
  v.close()
  return {entry,steps:ref.steps,sha256,restoreMs,firstMs}
}

const dir=mkdtempSync(join(tmpdir(),'wob-e5-')),html=join(dir,'archive.html')
let previous
const server=createServer((req,res)=>{
  if(req.url==='/e1'&&previous){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(previous);return}
  if(req.url!=='/'){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
  res.end(readFileSync(html))
})
try{
  console.log('E5 bundle bytes',JSON.stringify(await build(html)))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origins={file:pathToFileURL(html).href,http:'http://127.0.0.1:'+server.address().port+'/'}
  const historical=control(dir,true)
  if(historical)previous=readFileSync(new URL(historical))
  await cleanupBrowser(chrome,dir,origins.http,readFileSync(html),previous)
  await recovery(chrome,dir,origins.http)
  for(const [origin,url] of Object.entries(origins)){
    const profile=join(dir,origin)
    let records
    await chrome(profile,async(tab,call)=>{
      if(origin==='file')await exercise(tab,call,url,dir)
      const a=await tab(url)
      if(origin==='http')for(const size of [128,1000])console.log('E5_GAPS',JSON.stringify(await a.run(profileWorld,size)))
      records=await a.run(seed,expected)
    })
    await chrome(profile,async tab=>{
      const a=await tab(url)
      await a.run(({check,text},id)=>check(text('instance')===id&&text('mode')==='Read only','Selection lost on restart'),records.at(-1).id)
      for(const [i,{id,...row}] of records.entries()){
        const result=await a.run(replay,id,expected[i])
        console.log('E5_RESTART',JSON.stringify({origin,...row,...result,overTick:row.captureMs>=100}))
      }
    })
    console.log('PASS E5 · '+origin+' · 8 persisted journeys · 6,400 steps with ordered effects after process restart')
  }
}finally{
  server.close()
  rmSync(dir,{recursive:true,force:true,maxRetries:3})
}
