// Run uninstrumented pairs in alternating order on the same runner.
import assert from 'node:assert/strict'
import {engine} from './control.mjs'
import {legacy,historical} from './compare.mjs'
import {cpus} from 'node:os'
const [prior,candidate]=await Promise.all([engine(process.argv[2]||'.accepted'),engine('.')])
const dist=xs=>{
  const v=xs.slice().sort((a,b)=>a-b),p=q=>v[Math.ceil(q*v.length)-1]
  return {n:v.length,p50:p(.5),p95:p(.95),p99:p(.99)}
}
const rows=[prior,candidate].map(()=>({normal:[],day:[],spend:[],pairs:[]}))
function simulate(e,i,j){
  const w=e.createWorld(301,'Rowan',0,0)
  assert(e.switchHero(w,{name:'Mira',race:1,affinity:0},'auto'))
  const h=e.player(w),r=rows[i]
  let elapsed=0
  for(let n=1;n<=12000;n++){
    // Include all three actual player purchases in otherwise autonomous play.
    const spend=n<=3
    if(n===1)h.ore=9
    const start=performance.now()
    const bought=spend&&e.command(w,h,'forge')
    e.tick(w)
    const ms=performance.now()-start
    if(spend)assert(bought)
    if(j>=0)r[spend?'spend':n%600?'normal':'day'].push(ms)
    elapsed+=ms
  }
  if(j>=0)r.pairs.push(elapsed)
  return JSON.stringify(legacy(w))
}
for(let j=-2;j<11;j++){
  const [a,b]=j%2?[1,0]:[0,1]
  assert.equal(simulate([prior,candidate][a],a,j),simulate([prior,candidate][b],b,j))
}
const ratio=dist(rows[1].pairs.map((v,i)=>v/rows[0].pairs[i]))
console.log('FORGE_PAIR',JSON.stringify({cpu:cpus()[0].model,node:process.version,ratio,results:rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,dist(v)])))}))
assert(ratio.p50<=1.25)
const draft=prior.prepareFrontier(301,1000,'Rowan',0,0,false)
while(!draft.stage.slice()){}
const raw=await prior.encode(draft.finish())
const start=performance.now(),world=await candidate.decode(raw),ms=performance.now()-start
const after=await candidate.encode(world)
assert.equal(historical(after),raw)
console.log('FORGE_COLD',JSON.stringify({ms,from:Buffer.byteLength(raw),to:Buffer.byteLength(after),memory:process.memoryUsage()}))
