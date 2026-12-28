import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {historical} from '../forge/compare.mjs'
import {decode} from '../../src/persistence/codec.ts'

const log=(name,value)=>console.log('E2_'+name,JSON.stringify(value))
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')

// Installed only by the disposable CDP test client. Each tab has its own
// connection and can hold a writer between two committed transactions.
function install({openVault,encode,demo,tick,digest,check,until},name){
  const json=JSON.stringify
  const open=()=>openVault(name)
  const key=(id,slot)=>id+'/root/'+slot
  async function view(v,id,allowStage=false){
    const rows=await v.db.run(id+'/',false,m=>m)
    const [a,b]=[0,1].map(i=>JSON.parse(rows.get(key(id,i))))
    const used=new Set([...a.refs,...b.refs])
    const bytes=new TextEncoder()
    let size=0,unused=0
    for(const [k,value] of rows){
      size+=bytes.encode(k).length+bytes.encode(value).length
      if(k.includes('/body/')&&!used.has(k))unused++
    }
    check(allowStage||!rows.has(id+'/stage'),'Stage survived publication')
    const raw=await v.read(id)
    return {tick:raw.tick,serials:[a.serial,b.serial],size,unused,hash:await digest(raw.raw),
      snapshot:await digest(json([...rows]))}
  }
  async function publish(v,s,phase){
    tick(s.world)
    if(!phase)return s.save(s.world)
    const gate=Promise.withResolvers()
    let paused=false,error
    v.hook=async p=>{if(p===phase){paused=true;await gate.promise}}
    const done=s.save(s.world).catch(e=>{error=e})
    await until(()=>paused||error,'Pause after publication')
    if(error)throw error
    window.release=async()=>{
      gate.resolve()
      const result=await done
      if(error)throw error
      check(result.cleanupPending&&result.tick===s.world.tick,'Expected deferred cleanup')
    }
  }
  window.lab={
    async create(phase){
      const v=await open(),s=await (await v.preview(await encode(demo()))).confirm()
      tick(s.world)
      await s.save(s.world)
      await publish(v,s,phase)
      return s.id
    },
    async portable(id){return (await (await open()).read(id)).raw},
    async inspect(id,take=false){
      const v=await open()
      if(take)await v.takeover(id)
      return view(v,id)
    },
    async advance(id,transfer){
      const v=await open(),s=await v.takeover(id)
      await publish(v,s,transfer?'receipt:after':null)
      return view(v,id)
    },
    async resume(id,previous){
      const v=await open(),before=await view(v,id)
      check(json(before)===json(previous),'Restart changed rows or root identities')
      const writer=await v.takeover(id)
      tick(writer.world)
      const r=await writer.save(writer.world),after=await view(v,id)
      check(r.tick===203&&r.serial===4&&after.unused===0,'First request failed')
      for(const slot of [0,1]){
        const k=key(id,slot)
        const bytes=await v.db.run(id+'/',true,m=>{const body=m.get(k);m.delete(k);return body})
        const loaded=await v.read(id),control=demo(1,slot?203:202)
        check(loaded.raw===await encode(control),'Root differs from uninterrupted control')
        check(json(tick(loaded.world))===json(tick(control))&&await encode(loaded.world)===await encode(control),'Continuation differs')
        await v.db.run(id+'/',true,m=>m.set(k,bytes))
      }
      return after
    },
    async prepare(id){
      const v=await open(),s=await v.takeover(id)
      tick(s.world)
      window.portable=()=>encode(s.world)
      window.limited=async()=>{
        let attempts=0,failed,phase
        v.hook=p=>{phase=p;if(p==='stage:before')attempts++}
        try{await s.save(s.world)}catch(e){failed=e.name}
        check(!failed||failed==='QuotaExceededError','Unexpected calibration error '+failed)
        const stopped=phase
        const result=await view(v,id,!!failed)
        check(result.tick===(failed?202:203)&&attempts<=2,'Calibration changed verified tick')
        return {attempts,phase:stopped,failed:failed??null,tick:result.tick,unused:result.unused}
      }
      return view(v,id)
    }
  }
  return digest(document.scripts[0].textContent)
}

async function tabs(tab,url,html,name){
  const a=await tab(url),b=await tab(url)
  const expected=hash(html.toString().split('<script>')[1].split('</script>')[0])
  for(const page of [a,b])assert.equal(await page.run(install,name),expected)
  return [a,b]
}

async function transfer(a,b,id){
  const after=await b.run((_,id)=>window.lab.inspect(id,true),id)
  await a.run(()=>window.release())
  const final=await b.run((_,id)=>window.lab.inspect(id),id)
  assert.deepEqual(final,after)
  return after
}
const closeTabs=async pages=>{for(const page of pages)await page.close()}
const schedules=[null,'receipt:before','cleanup:before','receipt:after']
async function setup(tab,build){
  const [a,b]=await tabs(tab,build.url,build.html,build.name)
  build.rows=[]
  for(const phase of schedules){
    const id=await a.run((_,p)=>window.lab.create(p),phase)
    const snapshot=phase==='receipt:after'?await transfer(a,b,id):await b.run((_,x)=>window.lab.inspect(x),id)
    assert.equal(snapshot.tick,202)
    assert.deepEqual(snapshot.serials,[2,3])
    assert.equal(snapshot.unused,phase?1:0)
    build.rows.push({phase,id,snapshot})
    log('COMMITTED',{build:build.name,phase,...snapshot})
  }
  // The two unfinished requests stay suspended until this process exits.
}
async function restart(tab,build){
  const pages=await tabs(tab,build.url,build.html,build.name)
  for(const {phase,id,snapshot} of build.rows){
    const record=await pages[0].run((_,id,state)=>window.lab.resume(id,state),id,snapshot)
    log('REOPENED',{build:build.name,phase,...record,rootsChecked:2})
  }
  const {id}=build.rows.at(-1)
  const series=[]
  for(let i=0;i<32;i++){
    const a=pages[i%2],b=pages[1-i%2]
    await a.run((_,id)=>window.lab.advance(id,true),id)
    const {size,unused,tick,hash}=await transfer(a,b,id)
    assert.equal(tick,204+i)
    assert.equal(unused,build.name==='prior'?i+1:1)
    const raw=await b.run((_,id)=>window.lab.portable(id),id)
    assert.equal(createHash('sha256').update(raw).digest('hex'),hash)
    series.push({tick,size,unused,hash,original:createHash('sha256').update(historical(raw)).digest('hex')})
  }
  const clean=await pages[0].run((_,id)=>window.lab.advance(id,false),id)
  assert.equal(clean.unused,0)
  log('HANDOFF',{build:build.name,series,clean})
  await closeTabs(pages)
  return series.map(r=>r.original)
}

async function restrict(a,origin,quotaSize){
  await a.invoke('Storage.overrideQuotaForOrigin',{origin,quotaSize})
  const info=await a.invoke('Storage.getUsageAndQuota',{origin})
  assert.ok(info.overrideActive&&info.quota===quotaSize)
  // Allow Chrome's earlier cached write allowance to expire.
  await delay(35000)
  return info.usage
}

async function refusal(tab,call,url,dir,html){
  const [a,b]=await tabs(tab,url,html,'wob-generated')
  const id=await a.run(()=>window.lab.create('receipt:after'))
  await transfer(a,b,id)
  const before=await b.run(async({openVault},id)=>{
    const v=await openVault()
    return v.db.run(id+'/',false,m=>[0,1].map(i=>{
      const header=m.get(id+'/root/'+i)
      return [header,...JSON.parse(header).refs.map(k=>m.get(k))]
    }))
  },id)
  await closeTabs([a,b])
  const ui=await tab(url)
  await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dir})
  await ui.run(async({text,click,until,check})=>{
    check(text('clock')==='202'&&text('mode')==='Read only','Expected verified 202')
    click('take')
    await until(()=>text('mode').includes('Writer'),'writer ready')
  })
  const usage=await restrict(ui,new URL(url).origin,1)
  await ui.run(async({text,el,check,until,click})=>{
    click('step')
    if(text('condition')==='Unsaved')click('save')
    await until(()=>text('condition')==='Save failed','quota rejection '+text('condition'))
    check(text('clock')==='203'&&text('saved')==='202'&&text('message').includes('QuotaExceededError'),'Missing quota warning')
    check(!el('export').disabled,'Live export unavailable')
    click('export')
  })
  const file=join(dir,'expedition-203.json')
  for(let i=0;i<200&&!existsSync(file);i++)await delay(50)
  const bytes=readFileSync(file)
  assert.equal((await decode(bytes.toString())).tick,203)
  const read=await tab(url)
  const mode=await read.run(({text,check,el})=>{
    check(text('mode').includes('Read only')&&text('saved')==='202'&&el('take').disabled,'Expected read-only startup')
    return text('mode')
  })
  await read.run(install,'wob-generated')
  const state=await read.run(async({check},id,expected)=>{
    const db=new modules['persistence/database'].IndexedStore('wob-generated')
    await db.run(id+'/',false,m=>{
      for(const [i,[header,...bodies]] of expected.entries()){
        check(header===m.get(id+'/root/'+i),'Root changed on refusal')
        JSON.parse(header).refs.forEach((k,j)=>check(m.get(k)===bodies[j],'Body changed on refusal'))
      }
    })
    return window.lab.inspect(id)
  },id,before)
  log('REFUSAL',{quota:1,usage,mode,verified:state.tick,exportTick:203,exportHash:hash(bytes)})
  return {id,state,bytes:bytes.toString()}
}

// Give each limit a fresh origin so no trial inherits another trial's
// journal, stage or quota allowance. The same port serves all three profiles
// in a matched group. Keep the CDP sessions open during quota expiry.
async function calibrate(chrome,dir,prior,current){
  const groups=[],servers=[]
  try{
    for(const kib of [null,24,30,32,33,34,36,40,64,256,1024]){
      const server=createServer((req,res)=>{
        if(req.url!=='/'&&req.url!=='/e1'){res.writeHead(404);res.end();return}
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
        res.end(req.url==='/'?current.html:prior.html)
      })
      servers.push(server)
      server.listen(0,'127.0.0.1')
      await once(server,'listening')
      groups.push({origin:'http://127.0.0.1:'+server.address().port,kib,samples:[]})
    }
    const ready=Promise.withResolvers()
    ready.promise.catch(()=>{})
    let waiting=0
    const jobs=[prior,prior,current].map((build,i)=>chrome(join(dir,'cap'+i),async tab=>{
      const pages=[]
      for(const {origin,samples} of groups){
        const [a,b]=await tabs(tab,origin+(i===2?'/':'/e1'),build.html,'calibration')
        const id=await a.run((_,dirty)=>window.lab.create(dirty?'receipt:after':null),i!==0)
        if(i)await transfer(a,b,id)
        else await b.run((_,id)=>window.lab.inspect(id,true),id)
        const before=await b.run((_,id)=>window.lab.prepare(id),id)
        await a.close()
        const info=await b.invoke('Storage.getUsageAndQuota',{origin})
        samples[i]={fixture:['clean E.1','deferred E.1','deferred E.2'][i],logical:before.size,usage:info.usage}
        pages.push(b)
      }
      if(++waiting===3)ready.resolve()
      await ready.promise
      await Promise.all(groups.map(async({origin,kib,samples},index)=>{
        const b=pages[index]
        const cap=kib===null?114688:Math.ceil(Math.max(samples[0].usage+kib*1024,samples[1].usage+4096,samples[2].usage+4096))
        const usage=await restrict(b,origin,cap)
        Object.assign(samples[i],{cap,overrideUsage:usage},await b.run(()=>window.limited()))
        if(kib===null&&i===2){
          const raw=await b.run(()=>window.portable())
          const exported=await decode(raw)
          assert.equal(exported.tick,203)
          Object.assign(samples[i],{exportTick:exported.tick,exportHash:hash(raw)})
        }
      }))
    }).catch(err=>{ready.reject(err);throw err}))
    await Promise.all(jobs)
    for(const {kib,samples} of groups){
      const separated=samples[0].tick===203&&samples[1].tick===202&&samples[2].tick===203
      log('CALIBRATION',{kib,separated,samples})
    }
    // Test the observed admission regression independently of whether
    // browser allocation permits a threshold separating the two versions.
    for(const {kib,samples:[clean,old,next]} of groups){
      if(kib!==null&&clean.tick===203&&old.tick===203)assert.equal(next.tick,203,'Lost admission at '+kib+' KiB')
    }
  }finally{
    for(const server of servers)server.close()
  }
}

export async function cleanupBrowser(chrome,dir,url,html,old){
  const profile=join(dir,'rotations')
  const candidate={name:'candidate',url,html},prior={name:'prior',url:url+'e1',html:old}
  const builds=old?[prior,candidate]:[candidate]
  if(!old)console.log('SKIP E.1 historical comparison and calibration · set WOB_E1_CONTROL')
  await chrome(profile,async tab=>{
    for(const build of builds){
      log('BUILD',{name:build.name,sha256:hash(build.html)})
      await setup(tab,build)
    }
  })
  let portable
  await chrome(profile,async(tab,call)=>{
    let reference
    for(const build of builds){
      const hashes=await restart(tab,build)
      if(reference)assert.deepEqual(hashes,reference)
      reference=hashes
    }
    const [copy]=await Promise.all([refusal(tab,call,url,dir,html),old&&calibrate(chrome,dir,prior,candidate)])
    portable=copy
  })
  await chrome(profile,async tab=>{
    const a=await tab(url)
    await a.run(install,'wob-generated')
    const saved=await a.run((_,id,start)=>window.lab.resume(id,start),portable.id,portable.state)
    assert.equal(saved.hash,hash(portable.bytes))
    await a.run(async({openVault,check},raw)=>{
      const copy=await (await (await openVault('restored-export')).preview(raw)).confirm()
      check(copy.raw===raw&&copy.tick===203,'Export did not recover')
    },portable.bytes)
    log('RECOVERED',saved)
  })
}
