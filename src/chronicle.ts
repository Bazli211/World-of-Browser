// All text is composed on demand from pinned references. Callers escape before rendering.
import { events } from './civ.ts'
import { factionsIn } from './extensions.ts'
import { spec } from './regions.ts'
import type { World } from './engine.ts'

const tier=['Frontier','Outpost','Village','Stronghold']
const time=(w:World,t:number)=>Math.max(0,Math.ceil((t-w.tick)/10))+'s'
export function banner(w:World,i:number){
  const s=w.civ.sites[i],f=w.regions[i].controller
  return (f<0?'Unclaimed':factionsIn(w)[f].name)+' · '+tier[s.tier]+(s.tier?' · '+s.homes+' homes · '+s.unrest+' unrest':'')+
    (w.civ.pairs.some(p=>p.war?.site===i)?' · Under siege':w.civ.realms.some(a=>a.claim===i)?' · Contested':'')+
    (s.protected>w.tick?' · Protected '+time(w,s.protected):'')
}
export function diplomacy(w:World,f:number){
  const c=w.civ,q=c.crises.find(q=>q.f===f),groups=factionsIn(w)
  const rows=c.pairs.filter(p=>p.state!=='neutral'&&(p.a===f||p.b===f)).map(p=>{
    const u=p.war
    return p.state+' · '+groups[p.a===f?p.b:p.a].name+' · '+time(w,p.end)+
      (u?' · '+spec(w.regions[u.site]).name+' · '+(u.att===f?'attack ':'defense ')+(u.att===f?u.progress:-u.progress)+'/4':'')
  })
  if(q)rows.unshift(w.heroes[q.id-1].name+' · '+q.phase+(q.phase==='trial'?'':' · '+time(w,Math.max(q.due,q.phase==='mobilize'?w.heroes[q.king-1].trial:0))))
  return rows.join(' / ')
}
export function story(w:World,e:World['civ']['log'][number]){
  const [,kind,f,g,a,b,r,why,n]=e,groups=factionsIn(w)
  const actor=a?w.heroes[a-1].name:'Council',other=b?w.heroes[b-1].name:'Council'
  const peer=groups[g]?.name,place=r<0?'':spec(w.regions[r]).name
  const text:Record<string,string>={
    crown:actor+' claimed the vacant crown',vacate:actor+' abdicated to rest',
    succession:actor+' defeated '+other+' and took the crown',defend:actor+' defended the crown against '+other,
    commission:actor+' commissioned '+other,join:other+' left '+peer+' for '+(why==='refuge'?'refuge':'a new pledge'),
    defect:other+' left '+peer+' for safety under '+actor,refuse:other+' stayed loyal to '+peer,
    found:actor+' founded an outpost through local service',build:actor+' expanded to '+tier[n]+' after good harvests',
    shortage:'Supplies fell short by '+n,recover:'Harvests restored supply',decline:'Hunger reduced the settlement',abandon:'No active members remained',
    claim:actor+' contested the frontier with '+peer,aid:actor+' sent '+n+' food to '+peer,
    alliance:actor+' allied with '+peer+' after cooperation',renew:'Shared interests renewed the alliance with '+peer,
    expire:'Interests diverged from '+peer+' · one day of peace',
    war:actor+' declared war on '+peer+' over a disputed site',capture:actor+' took the site from '+peer+' through sustained pressure',
    hold:peer+' held off '+actor+' with a stronger defense',peace:'Truce with '+peer+' · '+why,
    petition:actor+' petitioned '+other+' · '+why+' '+n,concede:other+' settled the grievance of '+actor,
    mobilize:actor+' rallied against '+other+' · grievance '+n,rise:actor+' challenged '+other+' with '+n+' on the rebel side',
    standdown:actor+' stood down · '+why,revolt:actor+' overthrew '+other+' in a trial',repel:other+' defeated the uprising of '+actor,
    pact:actor+' secured a day of world peace'
  }
  return groups[f].name+(place?' · '+place:'')+' — '+text[kind]
}
export function totals(w:World){
  const count=(key:string)=>w.civ.counts[events.indexOf(key)]
  return count('war')+' wars · '+count('alliance')+' alliances · '+(count('crown')+count('succession'))+' reigns · '+count('rise')+' uprisings'
}
