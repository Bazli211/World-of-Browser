// node --expose-gc tests/persistence/runtime.mjs /path/to/a89bec7 > runtime.json
// Compare only fixed-step work. Exclude input selection, restoration,
// hashing, console I/O, and explicit collection from the timed intervals.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {cpus,availableParallelism} from 'node:os'
import {createHash} from 'node:crypto'
import {encode,decode} from '../../src/persistence/codec.ts'

const base=process.argv[2]||process.env.WOB_D1
assert.ok(base&&resolve(base)!==resolve('.'),'Supply a separate checkout of D.1-F a89bec7')
async function checkout(root){
  const load=file=>import(pathToFileURL(resolve(root,file)))
  const {tick,player,switchHero}=await load('src/engine.ts')
  const {ground,reader}=await load('src/regions.ts')
  const {basin}=await load('tests/navigation/fixtures.mjs')
  return {tick,player,switchHero,reader,ground,basin}
}
const [prior,current]=await Promise.all([checkout(base),checkout('.')])
const rosters={four:4,ten:10,maximum:12,twoSeats:10}
const repeat=17
const report={
  environment:{node:process.version,platform:process.platform,arch:process.arch,cpu:cpus()[0]?.model,parallelism:availableParallelism(),explicitGC:!!global.gc},
  baseline:'a89bec75f3cc6d05dde32d0b483e932026645792',size:[1000,1000],
  units:'microseconds, process CPU includes all threads',warmupSeed:7,
  design:'Three seeds in both implementation orders. Per run, 599 ordinary steps and a day step from the same boundary snapshot 17 times. Counts distinguish repeats from unique boundaries.',
  summary:[],trials:[]
}
const json=JSON.stringify
const stats=values=>{
  const a=values.toSorted((x,y)=>x-y)
  const q=p=>a[Math.ceil(p*a.length/100)-1]
  return {n:a.length,p50:q(50),p95:q(95),p99:q(99),max:q(100)}
}
function inputs(impl,w,name){
  if(name!=='twoSeats')return [{},new Map()]
  const t=w.tick
  function cmd(h,seat){
    const r=w.regions.find(a=>a.id===h.regionId)
    const goal=w.regions[(Math.floor(t/150)+seat)%2]
    const action=goal===r?{prey:(t+seat)%r.beasts.length}:{travel:goal.id}
    return {...action,attack:true,burst:t%11===0}
  }
  return [cmd(impl.player(w),0),new Map([[1,cmd(w.heroes[0],1)]])]
}
function fresh(impl,name,seed){
  const {w}=impl.basin(seed,{quiet:false})
  if(name!=='four')for(let i=0;i<6;i++)
    assert.ok(impl.switchHero(w,{name:'Reed'+i,race:i%2,affinity:i%4},'auto'))
  return w
}
function attach(impl,raw,source){
  const w=JSON.parse(raw)
  w.regions[1][impl.reader]=source.regions[1][impl.reader]
  return w
}
function time(impl,w,kind){
  const [cmd,guest]=inputs(impl,w,kind)
  const before=process.cpuUsage(),start=performance.now()
  const fx=impl.tick(w,cmd,guest)
  const elapsed=performance.now()-start,cpu=process.cpuUsage(before)
  return [fx,Math.round(elapsed*1000000)/1000,cpu.user+cpu.system]
}
async function run(name,seed,impl,version,raw,first){
  const freshWorld=fresh(impl,name,seed)
  // The D.1 reference gets its own freshly prepared reader. The candidate
  // reconstructs all records with the real portable codec from cold storage.
  let w=attach(impl,raw,freshWorld)
  if(version==='candidate')w=await decode(await encode(w))
  assert.equal(json(w),raw)
  assert.equal(w.heroes.length,rosters[name])
  const hash=createHash('sha256')
  const ordinary={wall:[],cpu:[]},day={wall:[],cpu:[]}
  global.gc?.()
  for(let i=0;i<599;i++){
    const [fx,wall,cpu]=time(impl,w,name)
    ordinary.wall.push(wall);ordinary.cpu.push(cpu)
    hash.update(json(fx)).update(json(w))
  }
  assert.equal(w.tick%600,599)
  const boundary=json(w)
  let expected
  for(let i=0;i<repeat;i++){
    const trial=attach(impl,boundary,w)
    const [fx,wall,cpu]=time(impl,trial,name)
    day.wall.push(wall);day.cpu.push(cpu)
    assert.equal(trial.tick%600,0)
    assert.equal(trial.heroes.length,rosters[name])
    const result=json([fx,trial])
    if(!i){expected=result;hash.update(result)}
    else assert.equal(result,expected)
  }
  return {name,version,first,seed,heroes:w.heroes.length,dayAt:w.tick+1,digest:hash.digest('hex'),ordinary,day}
}
for(const name of Object.keys(rosters)){
  const starts=new Map()
  for(const [i,seed] of [7,31,47,83,31,47,83].entries()){
    if(!starts.has(seed)){
      const control=fresh(prior,name,seed)
      assert.equal(json(control),json(fresh(current,name,seed)))
      if(name==='maximum'){
        // The two extra actors must be legitimate commissioned captains.
        for(let n=0;n<1200;n++)prior.tick(control)
        assert.equal(control.civ.members.filter(m=>m.origin!==-1).length,2)
      }
      starts.set(seed,json(control))
    }
    const order=i%2?[0,1]:[1,0]
    let digest
    for(const [position,k] of order.entries()){
      const row=await run(name,seed,k?current:prior,k?'candidate':'D.1',starts.get(seed),position===0)
      digest??=row.digest
      assert.equal(row.digest,digest,name+' seed '+seed)
      if(i)report.trials.push(row)
    }
  }
  for(const version of ['D.1','candidate']){
    const rows=report.trials.filter(v=>v.name===name&&v.version===version)
    const summarize=kind=>Object.fromEntries(['wall','cpu'].map(k=>[k,stats(rows.flatMap(row=>row[kind][k]))]))
    report.summary.push({name,version,heroes:rosters[name],runs:rows.length,ordinary:summarize('ordinary'),day:summarize('day')})
  }
}
console.log(json(report))
