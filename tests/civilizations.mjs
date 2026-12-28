// Natural cohorts. The only inputs after setup are empty ticks. An external observer
// consumes every new tuple on its emission tick before the ring can roll over.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {createWorld,tick,install} from '../src/engine.ts'
import {bundled} from '../src/regions.ts'
import {decode} from '../src/storage.ts'
import baseline from '../docs/v0.5.0/civilizations.json' with {type:'json'}
import {events,audit} from '../src/civ.ts'
import {story} from '../src/chronicle.ts'
import {legacy} from './forge/compare.mjs'
let v4Size=0
const json=JSON.stringify,bytes=x=>Buffer.byteLength(json(x))
const rows=[],proof={},replays={},traces=[],totals={}
let accounts=0,checks=0,peak=0,snapshot=0,added=0
function fork(key,w){
  if(replays[key])return
  const a=structuredClone(w),b=decode(json(w))
  for(let j=0;j<1200;j++){tick(a,{});tick(b,{})}
  assert.deepEqual(a,b);replays[key]=w.tick
}
function cohort(seed,two){
  const w=createWorld(seed,'Idle',seed%2,seed%4)
  if(two)install(w,bundled)
  const c=w.civ,log=[],pairs=new Set(),name=(two?'E':'V')+seed
  let prev,pre,multi=0,longest=0,civil=0,away=0,returns=0
  const lost=new Set(),sites=new Set(),served=new Set()
  const offers={open:0,eligible:0,proposed:0,selected:0}
  let recaptured=0,refuge=0,pledges=0
  audit.offer=(stage,n=1)=>{offers[stage]+=n}
  let income=0,kills=0
  const accountsForDay=books=>{
    accounts++
    books.forEach(({open,earned,paid,overflow,received,sent},f)=>{
      income+=earned[0]
      assert.deepEqual([c.realms[f].food,c.realms[f].wood],open.map((v,i)=>v+earned[i]-paid[i]-overflow[i]+(i?0:received-sent)))
    })
    assert.equal(books.reduce((sum,b)=>sum+b.received-b.sent,0),0)
    assert.equal(c.members[0].work,0)
    for(const f of [0,1])assert.ok(w.heroes.some(h=>!h.owned&&h.faction===f),'foraging independent of player')
  }
  for(let i=1;i<=60000;i++){
    const close=i%600===0
    if(close&&!replays.defection)pre=structuredClone(w)
    if(close)audit.close=accountsForDay
    tick(w,{})
    if(close)delete audit.close
    if(prev!==c.log.at(-1)){
      const fresh=c.log.slice(prev?c.log.indexOf(prev)+1:0)
      for(const e of fresh){
        log.push(e)
        const [t,k,f,g,a,b,r]=e
        if(k==='crown')served.add(f)
        if(k==='capture'){
          lost.add(g);if(lost.has(f))returns++
          sites.add(g+'/'+r)
          if(sites.delete(f+'/'+r))recaptured++
        }
        if(k==='join')e[7]==='refuge'?refuge++:pledges++
        if(['capture','hold','peace'].includes(k)&&r===1)away++
        if(k==='succession'&&c.members[a-1].origin!==-1)pairs.add(a)
        if(k==='defect')fork('defection',pre)
        if(k==='war')fork('campaign',w)
        if(k==='rise')fork('civil',w)
        if(k==='expire')fork('protection',w)
        if(!proof[k])proof[k]=[name,t]
      }
      prev=c.log.at(-1)
    }
    if(close){
      const active=c.sites.filter(s=>s.tier)
      const owners=w.regions.filter((_,i)=>c.sites[i].tier).map(r=>r.controller)
      if(active.length===2&&owners[0]===owners[1])multi++
      for(const p of c.pairs)if(p.war)longest=Math.max(longest,p.end-p.war.start)
      for(const q of c.crises)civil=Math.max(civil,i-q.start)
      if(i===59400)kills=w.heroes.reduce((s,h)=>s+h.kills,0)
      if(!replays.capture&&c.pairs.some(p=>p.war?.progress>=2))fork('capture',w)
    }
    if(i%300===0){
      const raw=json(w)
      assert.deepEqual(decode(raw),w);checks++
      v4Size=Math.max(v4Size,Buffer.byteLength(raw))
      // Preserve historical byte counters alongside actual current sizes.
      const prior=legacy(w)
      assert.equal(Buffer.byteLength(raw)-bytes(prior),8*w.heroes.length)
      peak=Math.max(peak,bytes(c));snapshot=Math.max(snapshot,bytes(prior))
      added=Math.max(added,bytes(prior.heroes.slice(3)))
    }
  }
  const counts=Object.fromEntries(events.map((k,i)=>[k,c.counts[i]]))
  for(const k of events)assert.equal(counts[k],log.filter(e=>e[1]===k).length)
  assert.deepEqual(c.log,log.slice(-64))
  assert.equal(w.heroes[0].level,1);assert.equal(w.heroes[0].kills,0)
  assert.ok(income&&served.size===2&&counts.commission===2&&counts.found&&c.sites.some(s=>s.tier)&&w.heroes.reduce((s,h)=>s+h.kills,0)>kills,name)
  const pending=c.pairs.filter(p=>p.war).length
  // Count actual routine contests once. A civil result also has a defend/succession tuple.
  const ordinary=counts.defend+counts.succession-counts.revolt-counts.repel
  assert.equal(counts.rise,counts.revolt+counts.repel+c.crises.filter(q=>q.phase==='trial').length)
  const retained=[...c.archive,...c.log]
  assert.equal(retained.filter(e=>e[1]==='commission').length,2)
  for(const event of log.filter(e=>e[1]==='revolt'||e[1]==='repel'))assert.ok(retained.includes(event))
  for(const event of c.archive)assert.ok(log.includes(event)&&!c.log.includes(event))
  delete audit.offer
  const superseded=offers.proposed-counts.refuse-counts.defect
  assert.ok(offers.eligible>=offers.proposed&&offers.proposed>=offers.selected&&offers.selected>=counts.refuse+counts.defect)
  assert.equal(counts.join,refuge+pledges)
  assert.equal(counts.war,counts.capture+counts.hold+counts.peace+pending)
  assert.ok(recaptured<=returns)
  const row={name,...counts,...offers,superseded,recaptured,refuge,pledges,ordinary,records:log.length,archived:c.archive.length,multi,away,returns,captain:pairs.size,claims:c.realms.filter(a=>a.claim>=0).length,pending,crises:c.crises.length,longest,civil}
  rows.push(row)
  for(const k of Object.keys(row).slice(1))if(row[k])totals[k]=(totals[k]||0)+1
  console.log(name,counts.war,counts.capture,counts.hold,counts.alliance,counts.revolt,counts.repel)
  if(!two&&counts.revolt){
    const win=log.find(e=>e[1]==='revolt'&&c.members[e[4]-1].origin>=0)
    if(win){
      const part=log.filter(e=>e[0]<=win[0]&&!['defend','refuse'].includes(e[1]))
      traces.push({name,events:part.map(e=>[e[0],e[1],story(w,e)])})
    }
  }
}
for(const two of [false,true])for(let seed=1;seed<=24;seed++)cohort(seed,two)
traces.sort((a,b)=>a.events.length-b.events.length)
const initial=rows.filter(r=>Number(r.name.slice(1))<=16)
const sum=(arr,key)=>arr.reduce((s,r)=>s+r[key],0)
const before=sum(baseline.rows,'defend')+sum(baseline.rows,'succession')-sum(baseline.rows,'revolt')-sum(baseline.rows,'repel')
const after=sum(initial,'ordinary')
assert.ok(after<before/2&&initial.every(r=>r.captain>0))
console.log('Ordinary contests on the original 32 worlds',before,'to',after)
const eventTotals=Object.fromEntries(Object.keys(rows[0]).slice(1).map(k=>[k,sum(rows,k)]))
const data={eventTotals,before,after,accounts,checks,peak,snapshot,added,proof,replays,totals,rows,chronicle:traces[0]}
if(process.argv[2])writeFileSync(process.argv[2],json(data)+'\n')
console.log({accounts,checks,peak,v4Size,snapshot,added,replays,totals})
for(const k of ['war','rise','succession','alliance','captain'])assert.ok(rows.slice(0,16).filter(r=>r[k]).length>=2,k)
for(const k of ['defect','refuse','aid','expire','peace','capture','hold','shortage','recover','revolt','repel','concede','multi','away','returns'])assert.ok(initial.some(r=>r[k]),k)
assert.ok(traces.length&&Object.keys(replays).length>=5)
assert.ok(peak<=12288)
