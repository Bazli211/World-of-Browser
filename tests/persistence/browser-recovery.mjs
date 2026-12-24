// Only the regression runner uses the historical checkout. The offline
// harness and every live checkpoint remain independent of the repository.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

export function control(dir,e1=false){
  const pinned=e1?'e9d3d4fc27504ec897e8e5620ad99cd70acb6524':'9340d46892d41f5d942c9451ffd42d6eec9e9e28'
  let page=e1?process.env.WOB_E1_CONTROL:process.env.WOB_E_CONTROL
  if(!page&&process.env.GITHUB_ACTIONS==='true'){
    const cwd=join(dir,e1?'e1':'control')
    mkdirSync(cwd)
    const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',timeout:45000}).trim()
    git('init','-q')
    git('fetch','--quiet','--depth=1','--no-tags','https://github.com/Bazli211/World-of-Browser.git',pinned)
    assert.equal(git('rev-parse','FETCH_HEAD'),pinned)
    git('checkout',pinned,'--','src','content','tools/persistence/build.mjs','package.json')
    page=join(cwd,'original.html')
    execFileSync(process.execPath,['tools/persistence/build.mjs',page],{cwd})
  }
  if(!page)return
  assert.equal(createHash('sha256').update(readFileSync(page)).digest('hex'),
    e1?'d732002b962a0e908558a7efb3f82f0c5db7c37d8f690f4b022f7dda9b50a898':'7e973d9cf8d2afc4d77215645a9eae3109ba46e24c70b2d5b19210c578dd0d37')
  return pathToFileURL(resolve(page)).href
}

// These functions run in the actual archive page. A stopped save has already
// completed its strict IDB transaction. Count logical bytes separately from
// the browser's quota, which includes other records and filesystem overhead.
async function interrupt({demo,encode,digest,tick,openVault,check},legacy){
  const v=await openVault('retry-test'),cases=[]
  const size=s=>new TextEncoder().encode(s).length
  for(const damage of ['body','header'])for(const slot of [0,1]){
    const first=await (await v.preview(await encode(demo(1,200)))).confirm(),id=first.id
    tick(first.world)
    await first.save(first.world)
    const key=id+'/root/'+slot
    await v.db.run(id+'/',true,m=>{
      if(damage==='header')m.set(key,'{')
      else check(m.delete(JSON.parse(m.get(key)).refs[0]),'Missing fixture body')
    })
    const s=await v.takeover(id)
    check(s.tick===(slot?201:200),'Wrong surviving copy')
    const sizes=[],extra=[]
    const rows=()=>v.db.run(id+'/',false,m=>m)
    const before=await rows()
    v.hook=phase=>{if(phase==='verify:before')throw Error('stopped')}
    for(let n=0;n<6;n++){
      tick(s.world)
      try{await s.save(s.world);throw Error('Unexpected publication')}
      catch(err){if(err.message!=='stopped')throw err}
      const m=await rows()
      check((await v.read(id)).raw===s.raw,'Invalidated surviving copy')
      for(const [k,val] of before)check(m.get(k)===val,'Published data changed')
      extra.push(m.size-before.size)
      sizes.push([...m].reduce((n,[k,val])=>n+size(k)+size(val),0))
    }
    v.hook=()=>{}
    if(legacy)check(extra.at(-1)>=6&&sizes.at(-1)>60000,'Control did not leak')
    else check(Math.max(...extra)<=2&&Math.max(...sizes)<60000,'Abandoned bodies accumulated')
    cases.push({damage,slot,id,tick:s.tick,hash:await digest(s.raw),extra,sizes})
  }
  v.close()
  return cases
}

async function resume({tick,digest,check,openVault},row){
  const v=await openVault('retry-test')
  const writer=await v.takeover(row.id)
  check(await digest(writer.raw)===row.hash,'Restart changed recovered checkpoint')
  const snapshot=()=>v.db.run(row.id+'/',false,m=>JSON.stringify([...m]))
  const before=await snapshot()
  for(let i=0;i<16;i++)tick(writer.world)
  window.attemptLimitedSave=async()=>{
    let phase='',failure=''
    v.hook=name=>{phase=name}
    try{await writer.save(writer.world)}catch(e){failure=e.name+' '+e.message}
    v.hook=()=>{}
    const unchanged=before===await snapshot()&&(await v.read(row.id)).raw===writer.raw
    v.close()
    return {phase,failure,unchanged}
  }
  return {tick:writer.tick,records:JSON.parse(before).length}
}

async function repair({tick,encode,digest,openVault,check},cases){
  const v=await openVault('retry-test'),results=[]
  for(const {damage,slot,id,tick:start,hash} of cases){
    const s=await v.takeover(id)
    check(await digest(s.raw)===hash,'Interrupted save published')
    for(let n=0;n<16;n++)tick(s.world)
    const next=await encode(s.world),receipt=await s.save(s.world)
    check(receipt.tick===start+16&&(await v.read(id)).raw===next,'Failed to save after restart')
    // Disable each slot separately inside this disposable profile.
    for(const cut of [slot,1-slot]){
      const k=id+'/root/'+cut
      const backup=await v.db.run(id+'/',true,m=>{
        check(!m.has(id+'/stage'),'Uncollected stage')
        const raw=m.get(k)
        check(m.delete(k),'Missing verified root')
        return raw
      })
      const remaining=await v.read(id)
      check(await digest(remaining.raw)===(cut===slot?hash:await digest(next)),'Dependent generation')
      await v.db.run(id+'/',true,m=>m.set(k,backup))
    }
    results.push({damage,slot,start,verified:receipt.tick,independent:2})
  }
  v.close()
  return results
}

export async function recovery(chrome,dir,url){
  const profile=join(dir,'retry'),origin=new URL(url).origin,old=control(dir)
  const print=(name,data)=>console.log('E1_'+name,JSON.stringify(data))
  let cases
  await chrome(profile,async tab=>{
    if(old){
      const a=await tab(old)
      print('CONTROL',(await a.run(interrupt,true)).map(({id,...rest})=>rest))
      await a.close()
    }else console.log('SKIP historical Chrome control · set WOB_E_CONTROL to the pinned F05-E HTML')
    const a=await tab(url)
    cases=await a.run(interrupt,false)
    print('INTERRUPT',cases.map(({id,...rest})=>rest))
  })
  // Chrome can report zero usage at cold startup. Verify the actual stored
  // bytes and acquire ownership before limiting the origin so the failed
  // transaction is a checkpoint, not an ownership change or startup probe.
  await chrome(profile,async tab=>{
    const a=await tab(url)
    const prior=await a.run(resume,cases[0])
    assert.ok(prior.records>0&&prior.tick===cases[0].tick)
    await a.invoke('Storage.overrideQuotaForOrigin',{origin,quotaSize:1})
    const info=await a.invoke('Storage.getUsageAndQuota',{origin})
    assert.ok(info.overrideActive&&info.quota===1,JSON.stringify(info))
    // Let the earlier write allowance expire with all connections closed.
    await new Promise(resolve=>setTimeout(resolve,35000))
    const outcome=await a.run(()=>window.attemptLimitedSave())
    print('QUOTA',{...prior,usage:info.usage,quota:info.quota,...outcome})
    assert.match(outcome.failure,/^QuotaExceededError/)
    assert.equal(outcome.phase,'stage:before')
    assert.equal(outcome.unchanged,true)
  })
  await chrome(profile,async tab=>{
    const a=await tab(url)
    print('RECOVERY',await a.run(repair,cases))
  })
}
