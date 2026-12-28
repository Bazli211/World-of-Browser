// No timing assertions here. Compare alternating trials on the same runner.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {engine} from '../forge/control.mjs'
import {from,packet,paid,store} from './examples.mjs'

const roots={before:process.env.WOB_F051||'.f051',after:'.'}
const labels=Object.keys(roots),q=JSON.stringify
const record=(type,data)=>console.log(type,q(data))
const now=()=>performance.now()
const stats=a=>{
  a.sort((a,b)=>a-b)
  const at=x=>+a[Math.ceil(a.length*x)-1].toFixed(4)
  return {n:a.length,median:at(.5),p95:at(.95),max:at(1)}
}
const bytes=x=>({bytes:Buffer.byteLength(x),units:x.length})

async function tools(label){
  const root=roots[label]
  const api=await from(root,'src/storage.ts'),{harness}=await from(root,'tests/ui-harness.mjs')
  return {label,api,harness}
}
function tasks({api,harness,label},raw,text,broken){
  const w=JSON.parse(raw),ui=harness()
  const [a,b]=api.slots,older=packet(8,raw),newer=packet(9,text)
  const db=store(new Map([[a,older],[b,newer]]))
  const unreadable=broken&&label==='after'
  const rev=unreadable?8:9
  const blob=new Blob([text])
  return {
    decode:()=>{
      if(unreadable)assert.throws(()=>api.decode(text),/Duplicate save field/)
      else assert.equal(api.decode(text).heroes[0].reinforcement,3)
    },
    select:()=>assert.equal(api.load(db).rev,rev),
    rotate:()=>{
      const copy=store(new Map([[a,older],[b,newer]]))
      api.save(copy,w)
      const loaded=api.load(copy)
      assert.equal(loaded.rev,rev+1)
      assert.equal(loaded.w.heroes[0].reinforcement,3)
    },
    preview:async()=>{
      ui.el('import').files=[blob]
      await ui.el('import').onchange()
      assert.equal(ui.el('modal').innerHTML.includes('confirmImport'),!unreadable&&blob.size<=api.SAVE_LIMIT)
    }
  }
}
async function paired(name,pair){
  const samples={before:[],after:[]}
  for(let i=0;i<40;i++){
    for(const label of i%2?labels.slice().reverse():labels){
      const start=now()
      await pair[label]()
      if(i>=9)samples[label].push(now()-start)
    }
  }
  record('SAVE_MS',{name,before:stats(samples.before),after:stats(samples.after)})
}
async function hosted(t,dir,world){
  const file=join(dir,t.label+'.json')
  writeFileSync(file,world)
  const {room}=await from(roots[t.label],'host/server.mjs'),g=room({file})
  g.server.listen(0,'127.0.0.1')
  await once(g.server,'listening')
  const origin='http://127.0.0.1:'+g.server.address().port
  const poll=async seat=>{
    const res=await fetch(origin+'/sync',{method:'POST',headers:{
      origin,authorization:'Bearer '+seat.token,'content-type':'application/json'},
      body:q({protocol:'wob-coop-2',content:'wob.base@1+wob.ember@1+world@4',action:{}})})
    assert.equal(res.status,200)
    const raw=await res.text()
    t.api.decode(raw)
    return raw
  }
  const snapshots=[]
  return {
    round:async()=>{
      // The active hero differs per seat. Compare each seat across revisions.
      snapshots.push(await Promise.all(g.seats.map(poll)))
      g.step()
    },
    snapshots,
    close:()=>g.server.close()
  }
}

if(process.argv[2]==='cold'){
  const [, , ,label,op]=process.argv
  const raw=process.env.FIXTURE,run=tasks(await tools(label),raw,raw,false)[op]
  const start=now()
  await run()
  console.log(now()-start)
}else{
  const raw=await paid(roots.before)
  assert.equal(await paid('.'),raw)
  const controls={before:await tools('before'),after:await tools('after')}
  const limit=controls.after.api.SAVE_LIMIT
  const unicode=JSON.parse(raw)
  unicode.heroes[0].memories=['雪 · a quoted "field"']
  const inputs={
    compact:raw,formatted:q(unicode,null,2),
    late:raw.slice(0,-1)+',"seed":91}',maximum:raw.padEnd(limit)
  }
  inputs.escaped=raw.replace(/"(?:[^"\\]|\\.)*"/g,s=>'"'+
    Array.from(JSON.parse(s),c=>c.codePointAt(0)>65535?c:'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')).join('')+'"')
  assert.deepEqual(JSON.parse(inputs.escaped),JSON.parse(raw))
  for(const op of ['decode','select','rotate','preview']){
    const samples={before:[],after:[]}
    for(let i=0;i<5;i++)for(const label of i%2?labels.slice().reverse():labels){
      const child=spawnSync(process.execPath,[import.meta.filename,'cold',label,op],
        {encoding:'utf8',env:{...process.env,FIXTURE:raw}})
      assert.equal(child.status,0,child.stderr)
      samples[label].push(Number(child.stdout.trim()))
    }
    record('COLD_MS',{op,before:stats(samples.before),after:stats(samples.after)})
  }
  for(const [kind,text] of Object.entries(inputs)){
    record('INPUT',{kind,...bytes(text),wrapper:bytes(packet(9,text))})
    const [a,b]=labels.map(k=>tasks(controls[k],raw,text,kind==='late'))
    for(const op of Object.keys(a))await paired(kind+'.'+op,{before:a[op],after:b[op]})
  }
  const dir=mkdtempSync(join(tmpdir(),'wob-snapshot-')),servers={}
  try{
    const e=await engine(roots.before),w=e.createWorld(21,'Rowan',0,0)
    e.install(w,e.bundled)
    e.switchHero(w,{name:'Mira',race:1,affinity:1},'auto')
    e.switchHero(w,{id:1},'auto')
    for(const label of labels)servers[label]=await hosted(controls[label],dir,q(w))
    await paired('two-seat-http',{before:servers.before.round,after:servers.after.round})
    assert.deepEqual(servers.before.snapshots,servers.after.snapshots)
    const last=servers.before.snapshots.at(-1)[0]
    record('INPUT',{kind:'snapshot',...bytes(last)})
    await paired('snapshot-decode',{before:()=>controls.before.api.decode(last),after:()=>controls.after.api.decode(last)})
  }finally{
    for(const server of Object.values(servers))server.close()
    rmSync(dir,{force:true,recursive:true})
  }
  for(const label of labels){
    const {api}=controls[label],m=new Map(),db=store(m),w=JSON.parse(raw)
    for(let i=1;i<=1100;i++){
      api.save(db,w)
      if(i===100||i===1100){
        assert.equal(api.load(db).rev,i)
        assert.equal(m.size,2)
        global.gc?.()
        const {heapUsed,rss}=process.memoryUsage()
        record('ROTATIONS',{label,i,heapUsed,rss,gc:!!global.gc,slots:m.size,bytes:[...m.values()].reduce((a,s)=>a+Buffer.byteLength(s),0)})
      }
    }
  }
}
