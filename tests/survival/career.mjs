// Test-only counterfactuals. Each policy gets a separate Node process. No
// switches, development seeds or telemetry are linked into Standard.
import {observed} from './observe.mjs'
import {registerHooks} from 'node:module'
import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import plan from './cohorts.json' with {type:'json'}
const [,,name,from,until=from,group='development']=process.argv
const first=Number(from),last=Number(until)
assert(['development','extended','confirmation'].includes(group))
if(group!=='development')assert(['parent','combined'].includes(name))
assert(plan.policies.includes(name)&&first>=plan[group][0]&&last<=plan[group][1]&&last>=first)
const defense=!['walk','parent'].includes(name),walk=!['defense','parent'].includes(name)
registerHooks({load(url,context,next){
  const result=next(url,context)
  if(!url.endsWith('/src/runefield.ts'))return result
  let source=String(result.source)
  const replace=(a,b)=>{assert.equal(source.split(a).length,2,a);source=source.replace(a,b)}
  if(!defense)replace('auto&&a===quiet','false&&auto&&a===quiet')
  if(!walk)replace('if(h.ore<oreCost','if(true||h.ore<oreCost')
  // At a break in fighting, depart only after both attack timers clear.
  // A recent step continues at full speed unless a new commitment intervenes.
  if(name==='break')replace('const home=camp(r,h.homeCamp),index',
    'if(h.move+1<w.tick&&(h.cooldown>w.tick||h.soul.shared>w.tick||live(r,h,3).length))return;const home=camp(r,h.homeCamp),index')
  return {...result,source}
}})
const {engine}=await import('../refund/stage.mjs'),m=await engine()
const {newLife}=await import('../../src/history.ts')
const {camp,dist,ground}=await import('../../src/regions.ts')
const hash=s=>createHash('sha256').update(s).digest('hex')
const limit=group==='extended'?plan.extendedDuration:plan.duration
for(let seed=first;seed<=last;seed++)for(const race of [0,1])for(const persona of ['Explorer','Hunter','Warden']){
  const natural=persona==='Explorer'
  if(!natural&&group==='extended')continue
  const w=m.start(race,false,seed,256),h=w.heroes[0],soul=h.soul.id
  if(!natural){h.persona=persona;h.life=newLife(persona)}
  assert(m.switchHero(w,{name:'Sky',race:1-race,affinity:0},'auto'))
  const report={name,seed,race,persona,natural,limit,earned:0,received:0,turns:0,exposure:0,defenses:0,
    launches:0,impacts:0,contacts:0,departures:0,learn:0,firstContact:0,firstDeparture:0,falls:[],
    reign:0,defections:0,captures:0,entered:0,seam:0,returned:0,intervals:[],admitted:0,service:0}
  const fx=createHash('sha256'),intervals=report.intervals
  const trace=process.env.TRACE&&natural?[]:null
  let visit,span,waiting=0
  function fund(t){
    if(span)return
    span={rank:h.reinforcement+1,funded:t,turn:report.turns,fundedAt:[m.region(w,h).id,m.region(w,h).clock,h.x,h.y],steps:0}
    intervals.push(span)
  }
  for(let t=1;t<=limit;t++){
    const r=m.region(w,h),site=h.regionId,x=h.x,y=h.y,f=h.falls,inside=m.atCamp(r,h),prior=h.reinforcement
    const {rows,effects}=observed(m.tick,w,{},new Map(),1)
    if(effects.length)fx.update(JSON.stringify([t,effects]))
    const z=m.region(w,h),changed=site!==z.id,move=!changed&&f===h.falls&&Math.abs(h.x-x)+Math.abs(h.y-y)===1
    const entry=m.atCamp(z,h)
    assert.equal(h.mode,'auto')
    assert.equal(h.soul.id,soul)
    if(trace&&rows.length&&(!intervals[0]?.paid||t<=intervals[0].paid+60))trace.push(...rows)
    if(rows.some(v=>v.kind==='turn')){
      report.turns++
      if(r.beasts.some(b=>!b.spawn&&dist(b,{x,y})<=1))report.exposure++
    }
    const shopping=rows.some(v=>v.kind==='shop')
    if(span&&shopping){
      report.admitted++
      span.admission??=[t,r.id,r.clock,h.hp,h.ore]
      span.choice??=t
      span.choiceTurn??=report.turns
      if(move)span.steps++
    }
    if(span&&inside&&rows.some(v=>v.kind==='turn'))report.service++
    if(span&&(shopping||inside&&rows.some(v=>v.kind==='turn')))span.opportunity??=[t,report.turns,r.id,r.clock]
    if(waiting&&prior===h.reinforcement&&(move||changed||rows.some(v=>['launch','cast'].includes(v.kind)))){
      intervals[waiting-1].resume=t
      waiting=0
    }
    for(const row of rows){
      if(row.kind==='reward'){report.earned+=row.ore-row.before;report.received+=row.xp}
      if(row.kind==='defend')report.defenses++
      if(row.kind==='launch')report.launches++
      if(row.kind==='impact')report.impacts++
      if(row.kind==='hit'){report.contacts++;report.firstContact||=t}
      if(row.kind==='hurt'&&row.hp<=row.damage)report.falls.push({t,site,clock:row.clock,hp:row.hp,attacker:row.attacker,damage:row.damage})
      if(row.kind==='forge'&&row.ok){
        assert(span&&inside&&row.before===row.ore+3&&row.rank===row.prior+1&&row.rank===span.rank)
        const fall=report.falls.at(-1)
        const deliberate=visit?.kind==='walk'&&visit.region===site&&visit.actor===row.id&&visit.falls===row.falls&&
          visit.controller===row.controller&&visit.clock+1===row.clock&&visit.x===row.x&&visit.y===row.y
        Object.assign(span,{paid:t,paidTurn:report.turns,clock:row.clock,site,x:row.x,y:row.y,
          cause:deliberate?'walk':visit?.kind==='walk'?'stay':visit?.kind??'present',
          entry:visit?.tick,arrivalClock:visit?.clock,before:row.before,after:row.ore,
          priorFalls:row.falls,afterFall:!!fall&&fall.site===site&&fall.clock+1===row.clock})
        waiting=span.rank
        span=null
        if(row.ore>=3&&row.rank<3)fund(t)
        visit=null
      }
    }
    if(h.ore>=3&&h.reinforcement<3)fund(t)
    if(!entry)visit=null
    else if(!inside||changed||f!==h.falls){
      const intent=rows.find(v=>v.kind==='intent')
      const purposeful=move&&shopping&&intent?.reason==='shop'&&dist(camp(r,h.homeCamp),{x,y})>1
      visit={tick:t,region:z.id,clock:z.clock,x:h.x,y:h.y,controller:h.mode,actor:h.id,falls:h.falls,
        kind:f!==h.falls?'recovery':changed?'gate':purposeful?'walk':intent?.action.goal?'retreat':'incidental'}
    }
    if(changed){report.departures++;report.firstDeparture||=t}
    if(Object.keys(h.build.ranks).length)report.learn||=t
    if(w.crowns.includes(h.id))report.reign++
    if(w.civ.log.at(-1)?.[0]===t)for(const event of w.civ.log){
      if(event[0]!==t||event[4]!==1)continue
      if(event[1]==='capture')report.captures++
      if(event[1]==='defect')report.defections++
    }
    if(z===w.regions[1]){
      report.entered||=t
      if(move&&((h.x>>5)!==(x>>5)||(h.y>>5)!==(y>>5)))report.seam||=t
    }else if(report.seam&&z===w.regions[0])report.returned||=t
  }
  if(trace)writeFileSync(process.env.TRACE+'/'+name+'-'+seed+'-'+race+'.jsonl',trace.map(r=>JSON.stringify(r)).join('\n')+'\n')
  assert.equal(report.falls.length,h.falls)
  assert.equal(intervals.filter(v=>v.paid).length,h.reinforcement)
  assert.equal(report.earned,h.ore+3*h.reinforcement)
  const file=await m.encode(w)
  assert.equal(await m.encode(await m.decode(file)),file)
  console.log(JSON.stringify({...report,initialRank:0,rank:h.reinforcement,ore:h.ore,kills:h.kills,
    level:h.level,xp:report.received,gold:h.gold,mastery:h.mastery,roster:w.heroes.length,
    routes:ground(w.regions[1]).router.stats,world:hash(file),effects:fx.digest('hex')}))
}
