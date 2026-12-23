// Global-day politics. This module has no engine runtime dependency.
import { ensure, bounded, only } from './regions.ts'
import type { World, Hero } from './engine.ts'

export const DAY=600
export const dayAt=(tick:number)=>1+Math.floor(tick/DAY)
export function restPolitics(w:World,id:number){
  const m=w.civ.members[id-1]
  m.work=m.shared=m.beaten=m.days=0
}
type Entry=[number,string,number,number,number,number,number,string,number]
export const events=['crown','defend','succession','vacate','commission','join','defect','refuse','found','build','shortage','recover','decline','abandon','claim','aid','alliance','renew','expire','war','capture','hold','peace','petition','concede','rise','standdown','revolt','repel','pact','mobilize']
export const reasons=['vacancy','trial','rest','charter','pledge','refuge','safety','loyalty','service','growth','hunger','harvest','deserted','frontier','surplus','trust','interests','dispute','supplied','defense','deadline','exhaustion','withdrawal','unrest','defeat','grievance','support','protection','succession','relief','mobilization','peace']
export const newRealm=()=>({food:0,wood:0,fatigue:0,loss:0,idle:0,next:0,policy:'gather',why:'service',claim:-1,streak:0,absent:0,short:0,cool:0})
export const newMember=(origin=-1,since=0)=>({origin,since,bout:-1,bid:false,loyal:60,changed:-3000,anger:0,days:0,work:0,shared:0,beaten:0})
export const newSite=(n:number)=>({tier:0,homes:0,unrest:0,fed:0,hungry:0,empty:0,protected:0,pressure:Array<number>(n).fill(0),service:Array<number>(n).fill(0)})
export function initialize(w:World){
  w.civ={v:3,archive:[],day:Math.floor(w.tick/DAY),realms:w.crowns.map(newRealm),members:w.heroes.map(h=>({...newMember(),...membership(w,h)})),
    sites:w.regions.map(()=>newSite(w.crowns.length)),pairs:[],crises:[],log:[],counts:events.map(()=>0)}
}
// First bids are a lifetime privilege. Recruitment uses its own cooldown.
function membership(w:World,h:Hero,changed=-1){
  const m=newMember()
  const own=h.life.battles.filter(b=>b.faction===h.faction&&b.tick>=changed)
  m.bout=Math.max(-1,...own.map(b=>b.tick))
  m.since=changed>=0?changed:m.bout>=0?m.bout:w.tick
  m.bid=!!(h.wins||h.life.battles.length||h.life.titles.length||w.duels.some(d=>d.fighters.some(a=>a.id===h.id)))
  return {since:m.since,bout:m.bout,bid:m.bid}
}
export type Civ={v:number,day:number,realms:ReturnType<typeof newRealm>[],members:ReturnType<typeof newMember>[],
  sites:ReturnType<typeof newSite>[],pairs:Pair[],crises:Crisis[],archive:Entry[],log:Entry[],counts:number[]}
type Pair={a:number,b:number,score:number,last:number,state:string,end:number,shared:number,war:null|{att:number,site:number,start:number,progress:number}}
type Crisis={f:number,king:number,id:number,start:number,due:number,phase:string,back:number,oppose:number}
// Move only displaced entries to the archive. A record never appears in both lists.
const importance=(kind:string)=>kind==='commission'?3:
  ['revolt','repel','found','crown'].includes(kind)?2:
  +['capture','alliance','defect','join','war','petition','rise','hold','abandon'].includes(kind)
export function record(w:World,kind:string,f:number,reason:string,actor=0,other=0,site=-1,g=-1,value=0){
  const c=w.civ,i=events.indexOf(kind)
  c.counts[i]=Math.min(1e9,c.counts[i]+1)
  c.log.push([w.tick,kind,f,g,actor,other,site,reason,value])
  if(c.log.length<=64)return
  const old=c.log.shift()!
  if(!importance(old[1]))return
  c.archive.push(old)
  if(c.archive.length>32){
    const ranks=c.archive.map(e=>importance(e[1]))
    c.archive.splice(ranks.indexOf(Math.min(...ranks)),1)
  }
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
// Derive legitimacy from the current reign and public conditions. No parallel title state.
export function legitimacy(w:World,king:Hero){
  const a=w.civ.realms[king.faction],start=king.life.titles[0]?.start??w.tick
  const defenses=king.life.battles.filter(b=>b.tick>=start&&b.faction===king.faction&&b.outcome==='defended').length
  return clamp(45+Math.min(20,Math.floor((w.tick-start)/DAY)*2)+Math.min(20,defenses*8)+
    (a.food>=5?5:0)-(a.short?25:0)-(a.loss?20:0)-Math.floor(a.fatigue/5))
}
export function nextContest(w:World,king:Hero){
  const last=w.civ.members[king.id-1].bout
  return last<(king.life.titles[0]?.start??0)?king.trial:Math.max(king.trial,last+2*DAY)
}
export function willing(w:World,h:Hero,king:Hero){
  const m=w.civ.members[h.id-1],a=w.civ.realms[h.faction]
  if(h===king||nextContest(w,king)>w.tick||m.days||w.civ.crises.some(q=>q.f===h.faction))return false
  // A first bid to prove oneself, a stronger record, public failures or a long wait.
  if(!m.bid)return true
  const wait=Math.floor((w.tick-Math.max(m.since,m.bout))/DAY)
  const merit=Math.min(20,Math.max(0,h.level-king.level)*3+Math.min(8,h.renown)+m.work)
  return merit+Math.min(120,wait*10)+m.anger+(a.short?10:0)>=legitimacy(w,king)+Math.floor(m.loyal/4)
}
export function contact(w:World,x:number,y:number){
  const a=Math.min(x,y),b=Math.max(x,y),pairs=w.civ.pairs
  let p=pairs.find(p=>p.a===a&&p.b===b)
  if(!p){
    p={a,b,score:0,last:0,state:'neutral',end:0,shared:0,war:null}
    pairs.push(p)
  }
  p.last=w.civ.day
  return p
}
export function friction(w:World,x:number,y:number){
  const p=contact(w,x,y)
  p.score=clamp(p.score-8,-100)
}
export const treaty=(w:World,a:number,b:number)=>a!==b&&w.civ.pairs.some(p=>p.end>w.tick&&p.state!=='war'&&involves(p,a)&&involves(p,b))
export function service(w:World,h:Hero,r:number){
  const s=w.civ.sites[r],a=s.service
  if(a[h.faction]<3){
    a[h.faction]++
    const m=w.civ.members[h.id-1]
    m.work=Math.min(24,m.work+1)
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
export const audit:{offer?:(stage:string,count?:number)=>void,close?:(books:Ledger[])=>void}={}
export function finish(w:World,f:number,kind:string,why:string){
  const c=w.civ,q=c.crises.find(q=>q.f===f)
  if(!q)return
  c.crises.splice(c.crises.indexOf(q),1)
  c.realms[f].cool=w.tick+3000
  for(const h of w.heroes)if(h.faction===f&&h.mode!=='dormant'){
    const m=c.members[h.id-1]
    m.days=0
    if(kind==='revolt'||kind==='repel')m.loyal=Math.max(55,m.loyal)
  }
  if(kind==='revolt'||kind==='repel')for(const [i,s] of c.sites.entries()){
    if(w.regions[i].controller===f)s.unrest=clamp(s.unrest-20)
  }
  record(w,kind,f,why,q.id,q.king)
}
export function reconcile(w:World,guests:Map<number,unknown>){
  for(const q of [...w.civ.crises]){
    const h=w.heroes[q.id-1]
    if(q.phase!=='trial'&&(h.mode!=='auto'||guests.has(h.id)||h.faction!==q.f||w.crowns[q.f]!==q.king))
      finish(w,q.f,'standdown','succession')
  }
}
export function contests(w:World,guests:Map<number,unknown>,trial:Actions['trial']){
  reconcile(w,guests)
  for(const q of [...w.civ.crises]){
    if(q.phase==='trial')continue
    if(w.tick-q.start>=3000){finish(w,q.f,'standdown','deadline');continue}
    const king=w.heroes[q.king-1],h=w.heroes[q.id-1]
    if(q.phase==='mobilize'&&w.tick>=Math.max(q.due,king.trial,h.trial)&&trial(w,h)){
      q.phase='trial'
      record(w,'rise',q.f,'support',h.id,king.id,-1,-1,q.back)
    }
  }
}
export function daily(w:World,guests:Map<number,unknown>,act:Actions){
  const c=w.civ,t=w.tick
  ensure(t===(c.day+1)*DAY)
  const day=++c.day,{realms:F,members:M,sites:S,pairs:P}=c
  const live=w.heroes.filter(h=>h.mode!=='dormant')
  const npc=(h:Hero)=>h.mode==='auto'&&!guests.has(h.id)
  const busy=(h:Hero)=>w.duels.some(d=>d.fighters.some(a=>a.id===h.id))
  const on=(f:number,r:number)=>live.some(h=>h.faction===f&&(npc(h)||M[h.id-1].work)&&h.regionId===w.regions[r].id)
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
  const priority=(i:number,n:number)=>(i+day)%n
  const supplied=new Set<number>()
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
    // Half of yesterday's perishable surplus spoils, rounded up. Keep six in sealed stores.
    pay(f,Math.max(0,Math.ceil((a.food-6)/2)))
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
    if(war(f)){
      if(!frozen){
        const due=Math.min(a.food,2)
        pay(f,due);book.unpaid+=2-due
        if(due===2)supplied.add(f)
        a.fatigue=clamp(a.fatigue+(due===2?10:20))
      }
    }else a.fatigue=Math.max(0,a.fatigue-15)
    if(!a.short&&book.unpaid)record(w,'shortage',f,'hunger',chair[f],0,-1,-1,book.unpaid)
    if(a.short&&!book.unpaid)record(w,'recover',f,'harvest',chair[f])
    a.short=book.unpaid?clamp(a.short+1):0
    a.loss=Math.max(0,a.loss-1)
  }
  function endWar(p:Pair,why:string,delta=0){
    const {att,site:r}=p.war!,def=rival(p,att)
    const loser=delta>0?def:delta<0?att:-1
    if(loser>=0){
      F[loser].loss=3
      const home=land[loser].find(i=>i!==r)
      if(home!==undefined)S[home].unrest=clamp(S[home].unrest+15)
    }
    if(delta>0){
      transfer(w,r,att);p.score=clamp(p.score-15,-100)
      land[def]=land[def].filter(i=>i!==r);land[att].push(r)
    }
    record(w,delta>0?'capture':delta<0?'hold':'peace',att,why,chair[att],chair[def],r,def)
    p.war=null;p.state='truce';p.end=t+1800
  }
  for(const p of P){
    if(p.state==='truce'&&t>=p.end){p.end=0;p.state='neutral'}
    if(!p.war||frozen)continue
    const u=p.war,{att,site:r}=u,def=rival(p,att),s=S[r]
    // Only locally sustained service projects pressure. Raw service remains full income.
    const score=(f:number)=>Math.min(s.pressure[f],Math.ceil(w.regions[r].influence[f]/2))+ +on(f,r)+ +supplied.has(f)- +(F[f].fatigue>=50)
    const here=(f:number)=>on(f,r)||s.pressure[f]>0
    const diff=score(att)-score(def)- +(s.tier===3)
    if(here(att)||here(def))u.progress+=clamp(diff,-2,here(att)?2:0)
    if(w.regions[r].controller!==def||F[att].idle)endWar(p,'withdrawal')
    else if(u.progress>=4&&here(att))endWar(p,'supplied',1)
    else if(u.progress<=-4)endWar(p,'defense',-1)
    else if(Math.max(F[att].fatigue,F[def].fatigue)>=70)endWar(p,'exhaustion')
    else if(t>=p.end)endWar(p,'deadline')
    else if(F[att].short&&F[def].short)endWar(p,'peace')
  }
  for(const s of S){
    const active=s.service.flatMap((n,f)=>n?[f]:[])
    for(const [i,f] of active.entries())for(const g of active.slice(i+1))contact(w,f,g)
  }
  const interests=(f:number)=>!land[f].length&&F[f].food>=11||w.heroes[chair[f]-1]?.persona==='Hunter'
  const disputed=new Set<Pair>(),contested=new Set<number>()
  for(const [f,a] of F.entries()){
    if(war(f)||frozen)continue
    if(a.claim>=0){
      const r=a.claim,g=w.regions[r].controller
      a.absent=on(f,r)||S[r].service[f]?0:a.absent+1
      if(a.absent>=2||g===f||g<0||treaty(w,f,g)){a.claim=-1;a.streak=a.absent=0}
    }
    for(const [r,s] of S.entries()){
      const area=w.regions[r],g=area.controller
      if(!s.tier||g===f||s.protected>t||treaty(w,f,g)||!s.pressure[f]&&a.claim!==r)continue
      if(a.claim<0&&interests(f)&&s.pressure[f]>=2&&!crisis(f)){
        a.claim=r;record(w,'claim',f,'frontier',chair[f],chair[g],r,g)
      }else if(r===a.claim)a.streak=s.pressure[f]>=2?clamp(a.streak+1):0
      if(s.pressure[f]&&(area.influence[f]>=6||a.claim===r&&a.streak>=2)){
        disputed.add(contact(w,f,g));contested.add(f*S.length+r)
        if(a.claim<0){a.claim=r;record(w,'claim',f,'frontier',chair[f],chair[g],r,g)}
      }
    }
  }
  for(const p of [...P]){
    const {a,b}=p
    const meeting=S.some(s=>s.service[a]&&s.service[b])
    if(p.shared||meeting)p.last=day
    if(!p.war)p.score=clamp(p.score+(disputed.has(p)?-12:8*p.shared+4*+meeting),-100)
    p.shared=0
    if(p.state==='alliance'&&t>=p.end){
      const renew=meeting&&!interests(a)&&!interests(b)&&p.score>=20
      p.state=renew?'alliance':'truce';p.end=t+(renew?3000:600)
      record(w,renew?'renew':'expire',a,renew?'trust':'interests',chair[a],chair[b],-1,b)
    }
    if(p.state==='neutral'&&day-p.last>=5)P.splice(P.indexOf(p),1)
  }
  for(const h of live)if(npc(h)){
    const a=F[h.faction],m=M[h.id-1]
    m.loyal=clamp(m.loyal+(a.short?-16:m.loyal<65?3:1)+m.shared-10*m.beaten-17*+(a.loss===3)-3*+(a.fatigue>=50))
  }
  function grievance(h:Hero){
    const f=h.faction,a=F[f],l=land[f],m=M[h.id-1]
    const unrest=Math.floor(l.reduce((n,i)=>n+S[i].unrest,0)/(l.length||1))
    return clamp(Math.max(unrest,100-m.loyal)+15*+(a.loss>0)+10*+(a.fatigue>=50))
  }
  const settled=new Set<number>()
  for(const [f,a] of F.entries()){
    const people=subjects(f),king=w.crowns[f],q=crisis(f)
    for(const h of people){
      const m=M[h.id-1]
      m.anger=grievance(h)
      m.days=h.id!==king&&king&&a.cool<=t&&m.anger>=60?clamp(m.days+1):0
    }
    if(q){
      settled.add(f)
      if(q.phase==='trial'||q.due>t)continue
      const h=w.heroes[q.id-1],m=M[q.id-1]
      q.back=1;q.oppose=1
      for(const b of people)if(b!==h&&b.id!==king){
        const tie=b.life.ties.find(v=>v.id===king)
        const friends=b.life.ties.find(v=>v.id===h.id)
        if(M[b.id-1].loyal<50+5*+(!!friends?.hunts)+5*+(!!tie?.losses)-5*+(!!tie?.hunts))q.back++
        else q.oppose++
      }
      if(q.phase==='petition'){
        if(afford(f,2)&&m.anger>=45&&m.anger<65){
          pay(f,2);m.loyal=clamp(m.loyal+20)
          for(const i of land[f])S[i].unrest=clamp(S[i].unrest-20)
          m.anger=grievance(h)
        }
        if(m.anger<45){finish(w,f,'concede','relief');continue}
        const p=war(f)
        if(p)endWar(p,'mobilization')
        q.phase='mobilize';q.due=t+(q.back>=q.oppose?600:1200)
        record(w,'mobilize',f,'grievance',q.id,king,-1,-1,m.anger)
      }
      continue
    }
    const score=(h:Hero)=>M[h.id-1].anger+M[h.id-1].work+Math.min(5,h.renown)+h.life.ties.filter(v=>v.hunts).length
    const candidates=people.filter(h=>h.level>=3&&h.trial<=t&&!busy(h)&&(!king||M[h.id-1].days>=2))
    const rank=(h:Hero)=>king?score(h):h.renown*25+M[h.id-1].work
    candidates.sort((h,k)=>rank(k)-rank(h)||priority(h.id,M.length)-priority(k.id,M.length))
    const h=candidates[0]
    if(!h)continue
    if(!king){act.trial(w,h);chair[f]=h.id;continue}
    settled.add(f)
    c.crises.push({f,king,id:h.id,start:t,due:t+600,phase:'petition',back:1,oppose:1})
    record(w,'petition',f,a.short?'hunger':a.loss?'defeat':'grievance',h.id,king,-1,-1,M[h.id-1].anger)
  }
  const origins=()=>M.filter(m=>m.origin>=0).map(m=>m.origin)
  function room(f:number){
    const used=origins()
    return !used.includes(f)&&used.length<2&&(f<2||used.length+[0,1].filter(i=>!used.includes(i)&&F[i].idle<5).length<2)
  }
  const movable=(h:Hero)=>npc(h)&&!w.crowns.includes(h.id)&&!busy(h)&&!h.journey&&
    !crisis(h.faction)&&!war(h.faction)&&t-M[h.id-1].changed>=3000
  type Offer={f:number,g:number,score:number,order:number,apply:()=>boolean}
  const pending:Offer[]=[]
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
      const policies:[string,number,string][]=[
        ['peace',crisis(f)?99:a.fatigue>=60?85:0,'grievance'],
        ['relief',a.short?90:0,'hunger'],['campaign',war(f)?75:0,'dispute'],
        ['recruit',room(f)?66:0,'charter'],['defend',land[f].length?50+6*+(style==='Warden'):0,'defense'],
        ['build',S.some((s,i)=>s.tier<3&&w.regions[i].controller===f)?51+6*+(style==='Explorer'):0,'growth'],
        ['contact',P.some(p=>involves(p,f)&&p.score>=20)?49+6*+(style==='Explorer'):0,'trust'],
        ['gather',a.food<5?60:48+6*+(style==='Hunter'),'service']]
      const [next,,why]=policies.sort((x,y)=>y[1]+4*+(y[0]===a.policy)-x[1]-4*+(x[0]===a.policy))[0]
      a.policy=next;a.why=why
      if(settled.has(f))continue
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
        if(f===g||war(f)||a.short||b.food>=4||b.idle||P.some(p=>involves(p,f)&&involves(p,g)&&p.score< -20)||!S.some(s=>s.service[f]&&s.service[g])||!afford(f,5))continue
        const give=Math.min(2,4-b.food)
        offer(90,0,()=>{
          if(!afford(f,give)||war(f))return false
          a.food-=give;b.food+=give;books[f].sent+=give;books[g].received+=give
          const p=contact(w,f,g);p.score=clamp(p.score+12,-100)
          record(w,'aid',f,'relief',id,chair[g],-1,g,give)
          return true
        },g)
      }
      for(const p of P){
        if(!involves(p,f)||settled.has(rival(p,f))||p.state!=='neutral'||crisis(f)||war(f))continue
        const g=rival(p,f),b=F[g],r=a.claim
        const consent=()=>!war(f)&&!war(g)&&!crisis(f)&&!crisis(g)&&!b.idle&&!a.idle&&p.state==='neutral'
        if(!consent())continue
        if(p.score>=20&&!disputed.has(p)&&p.last===day&&a.claim<0&&b.claim<0&&!(interests(f)&&!land[f].length||interests(g)&&!land[g].length)){
          offer(55+(style==='Explorer'?5:0),4,()=>{
            if(!consent())return false
            p.state='alliance';p.end=t+3000
            record(w,'alliance',f,'trust',id,chair[g],-1,g)
            return true
          },g)
        }
        const valid=()=>!frozen&&p.score<=-30&&contested.has(f*S.length+r)&&r>=0&&a.claim===r&&w.regions[r].controller===g&&
          !siege(r)&&S[r].protected<=t&&a.fatigue<50&&consent()
        if(valid())offer(50+(style==='Hunter'?6:0)+Math.min(15,a.streak),5,()=>{
          if(!valid())return false
          p.state='war';p.end=t+3000;p.war={att:f,site:r,start:t,progress:0}
          record(w,'war',f,'dispute',id,chair[g],r,g)
          return true
        },g)
      }
    }
    const refuge=empty&&f>=2&&day>=5
    if((refuge||!empty&&afford(f,2))&&t>=a.next&&!war(f)&&!crisis(f)){
      if(!refuge)audit.offer?.('open')
      const targets=live.filter(h=>h.faction!==f&&movable(h)&&
        (refuge||on(f,w.regions.findIndex(r=>r.id===h.regionId))||P.some(p=>involves(p,f)&&involves(p,h.faction))))
      if(!refuge&&targets.length)audit.offer?.('eligible',targets.length)
      targets.sort((x,y)=>M[x.id-1].loyal-M[y.id-1].loyal||priority(x.id,M.length)-priority(y.id,M.length))
      const h=targets[0]
      if(h){
        const g=h.faction,m=M[h.id-1]
        const welcome=refuge||a.food>F[g].food||people.some(b=>h.life.ties.some(k=>k.id===b.id&&k.hunts))
        const accepts=m.loyal<40&&welcome&&subjects(g).length>1
        if(!refuge)audit.offer?.('proposed')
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
    if(!refuge&&ideas[0]?.order===2&&ideas[0].g>=0)audit.offer?.('selected')
    if(ideas.length)pending.push(ideas[0])
  }
  const used=new Set<number>()
  pending.sort((a,b)=>a.order-b.order||b.score-a.score||priority(a.f,F.length)-priority(b.f,F.length))
  for(const p of pending){
    if(p.g>=0&&(used.has(p.f)||used.has(p.g)))continue
    if(p.apply()&&p.g>=0){used.add(p.f);used.add(p.g)}
  }
  audit.close?.(books)
  for(const m of M)m.work=m.shared=m.beaten=0
  for(const s of S){s.service.fill(0);s.pressure.fill(0)}
}
const range=(n:number,max:number)=>bounded(n,0,max)
export function validateCiv(w:World){
  const c=w.civ,N=w.crowns.length,H=w.heroes.length,R=w.regions.length
  const keys='v day realms members sites pairs crises log counts'
  if(c.v===1){
    only(c,keys)
    c.v=2;c.archive=[]
  }
  only(c,keys+' archive')
  const legacy=c.v===2
  ensure((legacy||c.v===3)&&c.day===Math.floor(w.tick/DAY)&&N<=26)
  const list=(v:unknown[],n:number)=>Array.isArray(v)&&v.length===n
  ensure(list(c.realms,N)&&list(c.members,H)&&list(c.sites,R)&&list(c.counts,events.length)&&c.counts.every(v=>range(v,1e9)))
  const faction=(i:number)=>range(i,N-1),hero=(i:number)=>bounded(i,1,H),site=(i:number)=>range(i,R-1)
  for(const [f,a] of c.realms.entries()){
    only(a,'food wood fatigue loss idle next policy why claim streak absent short cool')
    ensure(range(a.food,99)&&range(a.wood,99)&&range(a.fatigue,100)&&[a.loss,a.idle,a.streak,a.absent,a.short].every(n=>range(n,100)))
    ensure(a.claim<0?a.streak===0&&a.absent===0:!!c.sites[a.claim]?.tier&&w.regions[a.claim].controller!==f&&a.absent<=1)
    ensure(range(a.next,w.tick+3000)&&range(a.cool,w.tick+3000)&&(a.claim===-1||site(a.claim)))
    ensure(['gather','build','defend','relief','peace','campaign','contact','recruit'].includes(a.policy)&&reasons.includes(a.why))
  }
  const issued=new Set<number>()
  for(const [i,m] of c.members.entries()){
    const fields='origin loyal changed anger days work shared beaten'
    only(m,legacy?fields:fields+' since bout bid')
    if(legacy)Object.assign(m,membership(w,w.heroes[i],m.changed))
    ensure(range(m.since,w.tick)&&(m.changed<0||m.since===m.changed)&&typeof m.bid==='boolean')
    ensure(m.bout===-1||m.bid&&bounded(m.bout,m.since,w.tick))
    if(m.origin!==-1){
      ensure(i>=3&&faction(m.origin)&&!issued.has(m.origin)&&issued.size<2&&!w.heroes[i].owned&&w.heroes[i].mode==='auto')
      issued.add(m.origin)
    }
    ensure(bounded(m.changed,-3000,w.tick)&&[m.loyal,m.anger,m.days].every(n=>range(n,100))&&range(m.work,24)&&range(m.shared,1)&&range(m.beaten,1))
  }
  c.v=3
  c.sites.forEach((s,i)=>{
    only(s,'tier homes unrest fed hungry empty protected pressure service')
    ensure(range(s.tier,3)&&bounded(s.homes,+!!s.tier,2*s.tier)&&(!s.tier||faction(w.regions[i].controller)))
    ensure([s.unrest,s.fed,s.hungry,s.empty].every(n=>range(n,100))&&range(s.protected,w.tick+1200))
    ensure([s.pressure,s.service].every(arr=>list(arr,N)&&arr.every(n=>range(n,3))))
  })
  ensure(Array.isArray(c.pairs)&&c.pairs.length<=N*(N-1)/2&&Array.isArray(c.crises)&&c.crises.length<=N)
  ensure(issued.size===c.counts[events.indexOf('commission')])
  const fronts=new Set<number>(),sides=new Set<number>(),links=new Set<number>()
  for(const p of c.pairs){
    only(p,'a b score last state end shared war')
    const {a,b,state,end,war:u}=p,k=a*N+b
    ensure(faction(a)&&faction(b)&&a<b&&!links.has(k)&&bounded(p.score,-100,100)&&range(p.last,c.day)&&range(p.shared,1))
    links.add(k)
    ensure(end%DAY===0&&(state!=='truce'||end-w.tick<=1800))
    ensure(['war','alliance','neutral','truce'].includes(state)&&(state==='neutral'?end===0:bounded(end,w.tick+1,w.tick+(w.pactUntil>w.tick?3600:3000))))
    if(state!=='war'){ensure(u===null);continue}
    ensure(u!==null);only(u,'att site start progress')
    ensure(involves(p,u.att)&&site(u.site)&&!!c.sites[u.site].tier&&w.regions[u.site].controller===rival(p,u.att))
    ensure(range(u.start,w.tick)&&u.start%DAY===0&&end%DAY===0&&end-u.start>=3000&&bounded(u.progress,-3,3))
    ensure(!fronts.has(u.site)&&!sides.has(a)&&!sides.has(b))
    fronts.add(u.site);sides.add(a);sides.add(b)
  }
  const pending=new Set<number>()
  for(const q of c.crises){
    only(q,'f king id start due phase back oppose')
    const {f,king,id,phase,start,due}=q,h=w.heroes[id-1]
    ensure(faction(f)&&!pending.has(f)&&w.crowns[f]===king&&hero(king)&&hero(id)&&id!==king&&h.faction===f&&h.mode==='auto'&&h.level>=3)
    ensure(c.realms[f].cool<=start&&c.members[id-1].changed<=start)
    ensure(bounded(start,DAY,w.tick)&&start%DAY===0&&due%DAY===0&&bounded(due,start+DAY,start+1800)&&w.tick-start<3240)
    ensure(phase==='petition'||phase==='mobilize'||phase==='trial')
    ensure(phase==='petition'?due===start+DAY&&due>w.tick:due>=start+1200&&!sides.has(f))
    ensure(bounded(q.back,1,H)&&bounded(q.oppose,1,H)&&q.back+q.oppose<=H)
    if(phase!=='trial')ensure(w.tick-start<3000)
    if(phase==='trial')ensure(w.tick>=due&&w.duels.some(d=>d.faction===f&&d.fighters.some(a=>a.id===id)))
    pending.add(f)
  }
  ensure(Array.isArray(c.log)&&c.log.length<=64)
  ensure(Array.isArray(c.archive)&&c.archive.length<=32&&(!c.archive.length||c.log.length===64))
  let prev=0
  const seen=events.map(()=>0)
  for(const [i,e] of [...c.archive,...c.log].entries()){
    ensure(list(e,9))
    const [t,k,f,g,a,b,r,why,n]=e
    if(i<c.archive.length)ensure(importance(k))
    ensure(bounded(t,prev,w.tick)&&events.includes(k)&&reasons.includes(why)&&faction(f)&&(g===-1||faction(g)&&g!==f))
    ensure((!a&&a===0||hero(a))&&(b===0||hero(b))&&(r===-1||site(r))&&range(n,100))
    if(['war','capture','hold','peace','claim'].includes(k))ensure(site(r)&&faction(g))
    if(['alliance','renew','expire','aid','join','defect','refuse'].includes(k))ensure(faction(g))
    if(['rise','petition','standdown','revolt','repel','mobilize','concede','succession','defend'].includes(k))ensure(hero(a)&&hero(b)&&a!==b)
    if(k==='commission')ensure(hero(b)&&c.members[b-1].origin===f)
    if(k==='found'||k==='build')ensure(site(r)&&bounded(n,1,3))
    ensure(++seen[events.indexOf(k)]<=c.counts[events.indexOf(k)])
    prev=t
  }
}
