// Compare shipped readers and the playable path. The old build's "conflict" is
// deliberately destructive in a disposable map. A faster overwrite is not success.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {performance} from 'node:perf_hooks'
import {from,paid,store,packet} from '../integrity/examples.mjs'
const prior=process.env.WOB_F0511||'.f0511',roots=[prior,'.'],clock=()=>performance.now()
const raw=await paid('.'),old=packet(8,raw),current=packet(9,raw)
const large=packet(10,JSON.stringify(JSON.parse(raw),null,2).padEnd(480000))
const tools=await Promise.all(roots.map(async root=>({
  db:await from(root,'src/storage.ts'),ui:(await from(root,'tests/ui-harness.mjs')).harness
})))
const observed=Object.create(null)
function sample(i,name,start){
  const list=observed[name]??=[[],[]]
  list[i].push(clock()-start)
}
function trial(i){
  const {db,ui}=tools[i],[a,b]=db.slots
  const m=new Map([[a,old],[b,current]]),mem=store(m)
  let t=clock()
  if(i)db.inspect(mem)
  else db.load(mem)
  sample(i,'select',t)
  t=clock()
  const page=ui(m)
  sample(i,'title',t)
  t=clock()
  page.click('resume')
  sample(i,'continue',t)
  const blur=page.events['window:blur']
  t=clock();blur();sample(i,'rotate',t)
  const setter=m.set.bind(m)
  let tries=0
  m.set=(k,v)=>{setter(k,v);tries++;throw Error('interrupted')}
  blur()
  m.set=setter
  t=clock();blur();sample(i,'deferred',t)
  assert.equal(tries,1)
  assert.equal(db.load(mem).rev,i?12:13)
  const edited=JSON.parse(raw)
  edited.heroes[0].gold++
  db.save(mem,edited)
  t=clock();blur();sample(i,'conflict',t)
  assert.equal(db.load(mem).w.heroes[0].gold===edited.heroes[0].gold,!!i)
  t=clock()
  if(i)page.click('review')
  else db.load(mem)
  sample(i,'recheck',t)
  const big=ui(new Map([[a,old],[b,large]]))
  t=clock();big.click('resume');sample(i,'large',t)
  assert.equal(big.el('saved').textContent,'Saved locally')
}
if(process.argv[2]==='cold'){
  trial(+process.argv[3])
  console.log(JSON.stringify(observed))
}else{
  for(const temperature of ['cold','warm']){
    const n=temperature==='warm'?40:4
    for(let j=0;j<n;j++)for(const i of [j%2,1-j%2]){
      if(temperature==='warm')trial(i)
      else{
        const run=spawnSync(process.execPath,[process.argv[1],'cold',String(i)],{encoding:'utf8'})
        assert.equal(run.status,0,run.stderr)
        for(const [name,samples] of Object.entries(JSON.parse(run.stdout))){
          const pair=observed[name]??=[[],[]]
          pair[i].push(...samples[i])
        }
      }
    }
    for(const [name,pair] of Object.entries(observed)){
      const stats=pair.map(data=>{
        const values=data.slice(n===40?9:0).sort((a,b)=>a-b)
        const at=x=>Number(values[Math.ceil(x*values.length)-1].toFixed(3))
        return {n:values.length,median:at(.5),p95:at(.95),worst:at(1)}
      })
      console.log('FRESHNESS_MS',JSON.stringify({temperature,name,stats,pair}))
      delete observed[name]
    }
  }
  for(const [i,{db,ui}] of tools.entries()){
    const m=new Map([[db.slots[0],current]])
    let reads=0,writes=0
    m.get=k=>{reads++;return Map.prototype.get.call(m,k)}
    m.set=(k,v)=>{writes++;return Map.prototype.set.call(m,k,v)}
    const a=ui(m)
    a.click('resume')
    const idle=[reads,writes,Object.keys(a.events).length]
    a.advance(49)
    assert.deepEqual([reads,writes,Object.keys(a.events).length],idle)
    const samples=[]
    for(let j=1;j<=500;j++){
      a.events['window:blur']()
      if(j%100===0){
        global.gc()
        const {heapUsed,rss}=process.memoryUsage()
        samples.push({j,heapUsed,rss})
      }
    }
    assert.equal(m.size,2)
    assert.equal(writes,501)
    assert.equal(Object.keys(a.events).length,idle[2])
    console.log('HEAP',JSON.stringify({i,idle,reads,writes,samples}))
  }
}
