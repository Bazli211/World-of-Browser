// Global-day politics. This module has no engine runtime dependency.
import { ensure, bounded, only } from './regions.ts'
import type { World, Hero } from './engine.ts'

export const DAY=600
type Entry=[number,string,number,number,number,number,number,string,number]
export const events=['crown','defend','succession','vacate','commission','join','defect','refuse','found','build','shortage','recover','decline','abandon','claim','aid','alliance','renew','expire','war','capture','hold','peace','petition','concede','rise','standdown','revolt','repel','pact']
export const reasons=['vacancy','trial','rest','charter','pledge','refuge','safety','loyalty','service','growth','hunger','harvest','deserted','frontier','surplus','trust','interests','dispute','supplied','defense','deadline','exhaustion','withdrawal','unrest','defeat','grievance','support','protection','succession','relief','mobilization','peace']
export const newRealm=()=>({food:0,wood:0,fatigue:0,loss:0,idle:0,next:0,policy:'gather',why:'service',claim:-1,streak:0,absent:0,short:0,cool:0})
export const newMember=(origin=-1)=>({origin,loyal:60,changed:-3000,anger:0,days:0,work:0,shared:0,beaten:0})
export const newSite=(n:number)=>({tier:0,homes:0,unrest:0,fed:0,hungry:0,empty:0,protected:0,service:Array<number>(n).fill(0)})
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
export function daily(w:World){
  const c=w.civ
  ensure(w.tick===(c.day+1)*DAY)
  c.day++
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
  for(const m of c.members){
    only(m,'origin loyal changed anger days work shared beaten')
    ensure(m.origin===-1&&bounded(m.changed,-3000,w.tick)&&[m.loyal,m.anger,m.days].every(n=>range(n,100))&&range(m.work,24)&&range(m.shared,1)&&range(m.beaten,1))
  }
  c.sites.forEach((s,i)=>{
    only(s,'tier homes unrest fed hungry empty protected service')
    ensure(range(s.tier,3)&&bounded(s.homes,+!!s.tier,2*s.tier)&&(!s.tier||faction(w.regions[i].controller)))
    ensure([s.unrest,s.fed,s.hungry,s.empty].every(n=>range(n,100))&&range(s.protected,w.tick+1200))
    ensure(list(s.service,N)&&s.service.every(n=>range(n,3)))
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
