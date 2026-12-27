import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const median=v=>{const a=v.slice().sort((x,y)=>x-y),i=a.length>>1;return (a[i]+a[a.length%2?i:i-1])/2}
const stats=v=>({median:median(v),p90:v.slice().sort((x,y)=>x-y)[Math.ceil(v.length*.9)-1],max:Math.max(...v)})
export function summary(rows){
  const n=rows.length,sum=f=>rows.reduce((s,r)=>s+Number(f(r)),0)
  // Old rows may have continued after a pause. Preserve the reported
  // return but never count it as an uninterrupted success.
  return {n,complete:sum(r=>r.complete),uninterrupted:sum(r=>r.complete&&!r.pause),
    interrupted:sum(r=>!!r.pause),falls:sum(r=>r.falls),withoutFall:sum(r=>r.complete&&!r.falls),
    empty:sum(r=>r.full.first===null),early:sum(r=>r.full.first!==null&&r.full.first-r.entered<=300),
    outbound:sum(r=>r.out.first!==null),gap:stats(rows.map(r=>r.gap)),episodes:stats(rows.map(r=>r.full.episodes.length)),
    duration:stats(rows.map(r=>r.home?r.home-r.start:12000)),distinct:sum(r=>r.ids.length),
    hits:sum(r=>r.actors[1]?.mastery||0),kills:sum(r=>r.actors[1]?.kills||0),
    xp:sum(r=>r.actors[1]?.xp||0),damageTaken:sum(r=>r.actors[1]?.wounds||0),
    flags:rows.filter(r=>r.full.peak>2||r.peakChase>150||!r.complete||r.falls).map(r=>r.seed),
    species:[...new Set(rows.flatMap(r=>r.species))].sort(),
    worst:rows.slice().sort((a,b)=>b.gap-a.gap||a.seed-b.seed)[0].seed}
}
export function evaluate(route,a,b){
  const issues=[]
  const gate=(test,name)=>{if(!test)issues.push(name)}
  gate(b.complete===24,'completion')
  gate(!b.interrupted,'walk paused')
  if(route==='default'){
    gate(!b.falls,'falls');gate(b.early>=18,'early');gate(b.empty<=1,'empty')
    gate(b.gap.median<=500,'median');gate(b.gap.p90<=900,'p90')
    gate(b.episodes.median>=3&&b.episodes.median<=6,'episodes')
  }else if(route==='other'){
    gate(!b.falls,'falls');gate(b.empty<=3,'empty');gate(b.outbound>=18,'outbound');gate(b.gap.median<=600,'median')
  }else if(route==='late'){
    gate(b.falls<=1,'falls');gate(b.empty<=3,'empty');gate(b.gap.median<=750,'median')
  }else if(route==='small'){
    gate(b.falls<=a.falls,'falls');gate(b.episodes.median<=a.episodes.median+1,'episodes')
  }else if(route==='large'){
    gate(!b.falls,'falls');gate(b.gap.median<=a.gap.median,'median');gate(b.gap.p90<=a.gap.p90,'p90')
  }else if(route==='walk'){gate(b.withoutFall>=23,'survival');gate(!b.kills,'forced fight')}
  return {issues,review:{flags:b.flags,time:b.duration.median>a.duration.median*1.15,gap:b.gap.median>a.gap.median*1.1},
    ...(route==='large'?{stretch:b.gap.median<=.7*a.gap.median&&b.outbound>=18}:{})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [start,...files]=process.argv.slice(2)
  assert([1,101,201,301,401,501,601,701,801,901,1001,1101,1201,1301,1401].includes(+start))
  const data=files.flatMap(file=>readFileSync(file,'utf8').trim().split('\n').map(JSON.parse))
  const output={}
  for(const [name,rows] of Object.entries(Object.groupBy(data,r=>r.route))){
    const sets=Object.groupBy(rows,r=>r.policy)
    const get=key=>{
      const items=sets[key]
      assert.deepEqual(items.map(r=>r.seed).sort((a,b)=>a-b),Array.from({length:24},(_,i)=>+start+i))
      return summary(items)
    }
    const control=get('legacy'),candidate=get('encounters')
    output[name]={control,candidate,...evaluate(name,control,candidate)}
    const pauses=sets.encounters.filter(r=>r.pause).map(r=>[r.seed,r.pause])
    if(pauses.length)output[name].pauses=pauses
    output[name].controlPauses=sets.legacy.filter(r=>r.pause).map(r=>[r.seed,r.pause])
  }
  console.log(JSON.stringify(output,null,2))
// A score report can be complete and still contain a failed trip. Keep stdout
// machine-readable, and let acceptance automation fail without hiding the rows.
  if(Object.values(output).some(row=>row.issues.length))process.exitCode=1
}
