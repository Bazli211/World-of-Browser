// Global-day politics. This module has no engine runtime dependency.
import { ensure, bounded, only } from './regions.ts'
import type { World, Hero } from './engine.ts'

export const DAY=600
type Entry=[number,string,number,number,number,number,number,string,number]
export const events=['crown','defend','succession','vacate','commission','join','defect','refuse','found','build','shortage','recover','decline','abandon','claim','aid','alliance','renew','expire','war','capture','hold','peace','petition','concede','rise','standdown','revolt','repel','pact']
export const reasons=['vacancy','trial','rest','charter','pledge','refuge','safety','loyalty','service','growth','hunger','harvest','deserted','frontier','surplus','trust','interests','dispute','supplied','defense','deadline','exhaustion','withdrawal','unrest','defeat','grievance','support','protection','succession','relief','mobilization','peace']
export const newRealm=()=>({food:0,wood:0,fatigue:0,loss:0,idle:0,next:0,policy:'gather',why:'service',claim:-1,streak:0,absent:0,short:0,cool:0})
export const newMember=(origin=-1)=>({origin,loyal:60,changed:-3000,anger:0,days:0,work:0,shared:0,beaten:0})
export const newSite=(n:number)=>({tier:0,homes:0,unrest:0,fed:0,hungry:0,empty:0,protected:0,pressure:Array<number>(n).fill(0),service:Array<number>(n).fill(0)})
export function initialize(w:World){
  w.civ={v:1,day:Math.floor(w.tick/DAY),realms:w.crowns.map(newRealm),members:w.heroes.map(()=>newMember()),
    sites:w.regions.map(()=>newSite(w.crowns.length)),pairs:[],crises:[],log:[],counts:events.map(()=>0)}
}
export type Civ={v:number,day:number,realms:ReturnType<typeof newRealm>[],members:ReturnType<typeof newMember>[],
  sites:ReturnType<typeof newSite>[],pairs:Pair[],crises:Crisis[],log:Entry[],counts:number[]}
type Pair={a:number,b:number,score:number,last:number,state:string,end:number,shared:number,war:null|{att:number,site:number,start:number,progress:number}}
type Crisis={f:number,king:number,id:number,start:number,due:number,phase:string,back:number,oppose:number}
export function record(w:World,kind:string,f:number,reason:string,actor=0,other=0,site=-1,g=-1,value=0){
  const c=w.civ,i=events.indexOf(kind)
  c.counts[i]=Math.min(1e9,c.counts[i]+1)
  c.log.push([w.tick,kind,f,g,actor,other,site,reason,value])
  if(c.log.length>64)c.log.shift()
}
type Actions={
  commission:(w:World,f:number)=>number,
  pledge:(w:World,h:Hero,f:number,why:string,actor:number)=>boolean,
  trial:(w:World,h:Hero)=>string
}
const clamp=(v:number,lo=0,hi=100)=>Math.min(hi,Math.max(lo,v))
const rival=(p:Pair,f:number)=>p.a===f?p.b:p.a
const involves=(p:Pair,f:number)=>p.a===f||p.b===f
export const council=(w:World,f:number,guests:Map<number,unknown>)=>{
  const id=w.crowns[f]
  return id&&w.heroes[id-1].mode==='auto'&&!guests.has(id)?id:0
}
export const treaty=(w:World,a:number,b:number)=>a!==b&&w.civ.pairs.some(p=>p.end>w.tick&&p.state!=='war'&&involves(p,a)&&involves(p,b))
export function service(w:World,h:Hero,r:number){
  const s=w.civ.sites[r],a=s.service
  if(a[h.faction]<3){
    a[h.faction]++
    w.civ.members[h.id-1].work++
  }
  const owner=w.regions[r].controller
  if(w.pactUntil>w.tick||owner!==h.faction&&owner>=0&&(s.protected>w.tick||treaty(w,h.faction,owner)))return false
  s.pressure[h.faction]=Math.min(3,s.pressure[h.faction]+1)
  return true
}
function transfer(w:World,r:number,f:number){
  const s=w.civ.sites[r],area=w.regions[r]
  area.controller=f;area.influence.fill(0)
  if(f>=0)area.influence[f]=6
  s.tier=f<0?0:Math.max(1,s.tier-1)
  s.homes=Math.min(s.homes,s.tier*2)
  s.unrest=f<0?0:Math.max(30,s.unrest)
  s.fed=s.empty=s.hungry=0
  s.protected=w.tick+1200
  for(const a of w.civ.realms)if(a.claim===r){a.claim=-1;a.streak=a.absent=0}
}
// Only test observers consume the transient daily accounts. The simulation never reads them back.
type Ledger={open:number[],earned:number[],overflow:number[],paid:number[],received:number,sent:number,unpaid:number}
export const audit:{close?:(books:Ledger[])=>void}={}
export function daily(w:World,guests:Map<number,unknown>,act:Actions){
  const c=w.civ,t=w.tick
  ensure(t===(c.day+1)*DAY)
  const day=++c.day,{realms:F,members:M,sites:S,pairs:P}=c
  const live=w.heroes.filter(h=>h.mode!=='dormant')
  const npc=(h:Hero)=>h.mode==='auto'&&!guests.has(h.id)
  const busy=(h:Hero)=>w.duels.some(d=>d.fighters.some(a=>a.id===h.id))
  const on=(f:number,r:number)=>live.some(h=>h.faction===f&&h.regionId===w.regions[r].id)
  const war=(f:number)=>P.find(p=>p.war&&involves(p,f))
  const crisis=(f:number)=>c.crises.find(q=>q.f===f)
  const chair=F.map((_,f)=>council(w,f,guests))
  const land=F.map((_,f)=>S.map((s,i)=>s.tier&&w.regions[i].controller===f?i:-1).filter(i=>i>=0))
  const upkeep=(f:number)=>land[f].reduce((n,r)=>n+Math.ceil(S[r].homes/2),0)
  const subjects=(f:number)=>live.filter(h=>h.faction===f&&npc(h))
  const books:Ledger[]=F.map(a=>({open:[a.food,a.wood],earned:[0,0],overflow:[0,0],paid:[0,0],received:0,sent:0,unpaid:0}))
  function pay(f:number,x:number,y=0){
    F[f].food-=x;F[f].wood-=y;books[f].paid[0]+=x;books[f].paid[1]+=y
  }
  const afford=(f:number,x:number,y=0)=>F[f].food>=x+upkeep(f)&&F[f].wood>=y
  const frozen=t<=w.pactUntil
  const siege=(r:number)=>P.some(p=>p.war?.site===r)
  const costs=[ [2,3],[4,5],[6,8] ]
  // Production and compulsory costs use the preceding day's ownership.
  for(const [f,a] of F.entries()){
    const l=land[f],book=books[f],work=S.reduce((n,s)=>n+s.service[f],0)
    const staffed=live.some(h=>h.faction===f)
    a.idle=staffed?0:clamp(a.idle+1)
    const forage=+(staffed&&!l.length)
    let food=forage+ +(work>0)+ +(work>=3),wood=forage+ +(work>0)
    for(const r of l){
      const s=S[r]
      if(siege(r)||crisis(f)?.phase==='mobilize')continue
      const worked=s.service[f]>0
      food+=Math.min(s.homes,s.tier*(worked?2:1))
      if(worked)wood+=s.tier
    }
    book.earned=[food,wood]
    book.overflow=[Math.max(0,a.food+food-99),Math.max(0,a.wood+wood-99)]
    a.food=Math.min(99,a.food+food);a.wood=Math.min(99,a.wood+wood)
    for(let j=0;j<l.length;j++){
      const r=l[(day+j)%l.length],s=S[r],need=Math.ceil(s.homes/2),due=Math.min(a.food,need)
      pay(f,due);book.unpaid+=need-due
      if(due<need){
        s.hungry=clamp(s.hungry+1);s.fed=0;s.unrest=clamp(s.unrest+15)
        if(s.unrest>=60&&s.hungry>=2){
          if(s.tier>1){s.tier--;s.homes=s.tier*2}
          else s.homes=1
          s.hungry=0;record(w,'decline',f,'hunger',chair[f],0,r)
        }
      }else{
        s.fed=clamp(s.fed+1);s.hungry=0;s.unrest=clamp(s.unrest-5)
        s.homes=Math.min(2*s.tier,s.homes+1)
      }
      if(staffed)s.empty=0
      else if(!frozen&&++s.empty>=3){
        record(w,'abandon',f,'deserted',0,0,r)
        transfer(w,r,-1)
      }
    }
    // campaign supply
    if(!a.short&&book.unpaid)record(w,'shortage',f,'hunger',chair[f],0,-1,-1,book.unpaid)
    if(a.short&&!book.unpaid)record(w,'recover',f,'harvest',chair[f])
    a.short=book.unpaid?clamp(a.short+1):0
    a.loss=Math.max(0,a.loss-1)
  }
  for(const h of live)if(npc(h)){
    const a=F[h.faction],m=M[h.id-1]
    m.loyal=clamp(m.loyal+(a.short?-12:3)+2*m.shared-6*m.beaten)
    m.anger=100-m.loyal
  }
  // mandatory outcomes
  const origins=()=>M.filter(m=>m.origin>=0).map(m=>m.origin)
  function room(f:number){
    const used=origins()
    return !used.includes(f)&&used.length<2&&(f<2||used.length+[0,1].filter(i=>!used.includes(i)&&F[i].idle<5).length<2)
  }
  const movable=(h:Hero)=>npc(h)&&!w.crowns.includes(h.id)&&!busy(h)&&!h.journey&&
    !crisis(h.faction)&&!war(h.faction)&&t-M[h.id-1].changed>=3000
  type Offer={f:number,g:number,score:number,order:number,apply:()=>boolean}
  const pending:Offer[]=[]
  const priority=(i:number,n:number)=>(i+day)%n
  // Build the complete shortlist before any voluntary expenditure.
  for(const [f,a] of F.entries()){
    const id=chair[f],people=subjects(f),king=w.heroes[id-1]
    const style=king?.persona??people[0]?.persona
    const empty=a.idle>0&&!land[f].length
    const ideas:Offer[]=[]
    function offer(score:number,order:number,apply:()=>boolean,g=-1){
      ideas.push({score,order,apply,f,g})
    }
    if(!empty){
      const next=a.short?'relief':war(f)?'campaign':style==='Warden'?'defend':style==='Explorer'?'build':'gather'
      if(next!==a.policy){a.policy=next;a.why=a.short?'hunger':war(f)?'dispute':'service'}
      if(day>=2&&w.crowns[f]&&room(f)&&afford(f,3,2)){
        offer(75+(!people.some(h=>h.id!==id)?10:0),2,()=>{
          if(!room(f)||!afford(f,3,2))return false
          const recruit=act.commission(w,f)
          if(!recruit)return false
          pay(f,3,2);record(w,'commission',f,'charter',id,recruit);return true
        })
      }
      for(const [r,s] of S.entries()){
        const k=s.tier
        if(w.regions[r].controller!==f||!s.service[f]||k===3||siege(r)||a.short||crisis(f))continue
        if(!k?(frozen||s.protected>t||w.regions[r].influence[f]<6):(s.fed<k+1||s.unrest>=50-10*k))continue
        const [x,y]=costs[k]
        if(afford(f,x+1,y))offer((k?46:65)+(style==='Explorer'?6:0)+Math.min(12,s.fed),3,()=>{
          if(!afford(f,x+1,y)||s.tier!==k||w.regions[r].controller!==f)return false
          pay(f,x,y);s.tier++;s.homes=s.tier*2;s.fed=0
          record(w,k?'build':'found',f,k?'growth':'service',id,0,r,-1,s.tier)
          return true
        })
      }
      for(const [g,b] of F.entries()){
        if(f===g||war(f)||a.short||b.food>=4||b.idle||!S.some(s=>s.service[f]&&s.service[g])||!afford(f,5))continue
        const give=Math.min(2,4-b.food)
        offer(90,0,()=>{
          if(!afford(f,give)||war(f))return false
          a.food-=give;b.food+=give;books[f].sent+=give;books[g].received+=give
          record(w,'aid',f,'relief',id,chair[g],-1,g,give)
          return true
        },g)
      }
      // proposals
    }
    const refuge=empty&&f>=2&&day>=5
    if((refuge||!empty&&afford(f,2))&&t>=a.next&&!war(f)&&!crisis(f)){
      const targets=live.filter(h=>h.faction!==f&&movable(h)&&
        (refuge||on(f,w.regions.findIndex(r=>r.id===h.regionId))||P.some(p=>involves(p,f)&&involves(p,h.faction))))
      targets.sort((x,y)=>M[x.id-1].loyal-M[y.id-1].loyal||priority(x.id,M.length)-priority(y.id,M.length))
      const h=targets[0]
      if(h){
        const g=h.faction,m=M[h.id-1]
        const welcome=refuge||a.food>F[g].food||people.some(b=>h.life.ties.some(k=>k.id===b.id&&k.hunts))
        const accepts=m.loyal<40&&welcome&&subjects(g).length>1
        if(!refuge||accepts)offer(accepts?74:18,2,()=>{
          if(!movable(h)||h.faction!==g||war(f)||crisis(f)||(!refuge&&!afford(f,2)))return false
          a.next=t+3000
          if(!accepts||subjects(g).length<2){record(w,'refuse',f,'loyalty',id,h.id,-1,g);return true}
          if(!act.pledge(w,h,f,refuge?'refuge':'safety',id))return false
          if(!refuge)pay(f,2)
          return true
        },g)
      }
    }
    ideas.sort((x,y)=>y.score-x.score||x.order-y.order)
    if(ideas.length)pending.push(ideas[0])
  }
  const used=new Set<number>()
  pending.sort((a,b)=>a.order-b.order||b.score-a.score||priority(a.f,F.length)-priority(b.f,F.length))
  for(const p of pending){
    if(p.g>=0&&(used.has(p.f)||used.has(p.g)))continue
    if(p.apply()&&p.g>=0){used.add(p.f);used.add(p.g)}
  }
  audit.close?.(books)
  for(const h of live){
    const m=M[h.id-1]
    m.work=m.shared=m.beaten=0
  }
  for(const s of S){s.service.fill(0);s.pressure.fill(0)}
}
const range=(n:number,max:number)=>bounded(n,0,max)
export function validateCiv(w:World){
  const c=w.civ,N=w.crowns.length,H=w.heroes.length,R=w.regions.length
  only(c,'v day realms members sites pairs crises log counts')
  ensure(c.v===1&&c.day===Math.floor(w.tick/DAY)&&N<=26)
  const list=(v:unknown[],n:number)=>Array.isArray(v)&&v.length===n
  ensure(list(c.realms,N)&&list(c.members,H)&&list(c.sites,R)&&list(c.counts,events.length)&&c.counts.every(v=>range(v,1e9)))
  const faction=(i:number)=>range(i,N-1),hero=(i:number)=>bounded(i,1,H),site=(i:number)=>range(i,R-1)
  for(const a of c.realms){
    only(a,'food wood fatigue loss idle next policy why claim streak absent short cool')
    ensure(range(a.food,99)&&range(a.wood,99)&&range(a.fatigue,100)&&[a.loss,a.idle,a.streak,a.absent,a.short].every(n=>range(n,100)))
    ensure(range(a.next,w.tick+3000)&&range(a.cool,w.tick+3000)&&(a.claim===-1||site(a.claim)))
    ensure(['gather','build','defend','relief','peace','campaign','contact','recruit'].includes(a.policy)&&reasons.includes(a.why))
  }
  const issued=new Set<number>()
  for(const [i,m] of c.members.entries()){
    only(m,'origin loyal changed anger days work shared beaten')
    if(m.origin!==-1){
      ensure(i>=3&&faction(m.origin)&&!issued.has(m.origin)&&issued.size<2&&!w.heroes[i].owned&&w.heroes[i].mode==='auto')
      issued.add(m.origin)
    }
    ensure(bounded(m.changed,-3000,w.tick)&&[m.loyal,m.anger,m.days].every(n=>range(n,100))&&range(m.work,24)&&range(m.shared,1)&&range(m.beaten,1))
  }
  c.sites.forEach((s,i)=>{
    only(s,'tier homes unrest fed hungry empty protected pressure service')
    ensure(range(s.tier,3)&&bounded(s.homes,+!!s.tier,2*s.tier)&&(!s.tier||faction(w.regions[i].controller)))
    ensure([s.unrest,s.fed,s.hungry,s.empty].every(n=>range(n,100))&&range(s.protected,w.tick+1200))
    ensure([s.pressure,s.service].every(arr=>list(arr,N)&&arr.every(n=>range(n,3))))
  })
  ensure(list(c.pairs,0)&&list(c.crises,0))
  ensure(Array.isArray(c.log)&&c.log.length<=64)
  let prev=0
  const seen=events.map(()=>0)
  for(const e of c.log){
    ensure(list(e,9))
    const [t,k,f,g,a,b,r,why,n]=e
    ensure(bounded(t,prev,w.tick)&&events.includes(k)&&reasons.includes(why)&&faction(f)&&(g===-1||faction(g)&&g!==f))
    ensure((!a&&a===0||hero(a))&&(b===0||hero(b))&&(r===-1||site(r))&&range(n,100))
    ensure(++seen[events.indexOf(k)]<=c.counts[events.indexOf(k)])
    prev=t
  }
}
