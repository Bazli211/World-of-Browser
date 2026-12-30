// Reuse each revision's actual survival observer. Adapt only the test cohort and
// collect a trial ledger from the already running world. No changed live inputs.
import {registerHooks} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import spec from './contract.json' with {type:'json'}
const [root,raw]=process.argv.slice(2)
const seed=Number(raw)
const range=[spec.development.careers,spec.locked.careers].find(([a,b])=>seed>=a&&seed<=b)
assert(range)
const more=seed<range[0]+8
const source=resolve(root)

const steps=[]
globalThis.__phase=(w,d,moves)=>{
 steps.push([w.tick,d.age,d.faction,...d.fighters.map((a,i)=>{
  const c=w.heroes[a.id-1].soul.pending
  return [a.id,a.x,a.y,a.hp,c?.id,c?.due,moves[i].aim]
 })])
}
registerHooks({load(url,ctx,next){
 const m=next(url,ctx)
 let s=String(m.source)
 if(url.endsWith('/tests/survival/cohorts.json')){
  const plan=JSON.parse(s)
  plan.development=range;plan.extended=[range[0],range[0]+7]
  return {...m,source:JSON.stringify(plan)}
 }
 if(url.endsWith('/src/arena.ts')){
   const k='if(w.progression)duelRunes'
   assert.equal(s.split(k).length,2)
   return {...m,source:s.replace(k,'globalThis.__phase(w,d,actions);'+k)}
 }
 if(!url.split('?')[0].endsWith('/tests/survival/career.mjs'))return m
 const edit=(a,b)=>{assert.equal(s.split(a).length,2);s=s.replace(a,b)}
 edit('const fx=createHash','const campaigns=[],bids=[],held=[],seen=new Set();let eligible=0,firstCrown=0;const fx=createHash')
 edit('if(w.crowns.includes(h.id))report.reign++',`
    if(h.mode!=='dormant'&&h.level>=3&&h.trial<=t)eligible++
    if(w.crowns.includes(h.id)){
      firstCrown||=t;report.reign++
      if(!held.includes(h.faction))held.push(h.faction)
    }
    for(const d of w.duels){
     const i=d.fighters.findIndex(p=>p.id===h.id)
     if(i<0)continue
     const key=d.faction+':'+(t-d.age)
     if(seen.has(key))continue
     seen.add(key)
     campaigns.push({t,defender:i===1,opponent:w.heroes[d.fighters[1-i].id-1].race})
    }
    for(const e of w.civ.log)if(e[0]===t&&(e[4]===1||e[5]===1))bids.push(e)`)
 edit('...report,initialRank','...report,eligible,firstCrown,campaigns,bids,tape:globalThis.__tape(),initialRank')
 return {...m,source:s}
}})
globalThis.__tape=()=>steps.splice(0)
process.chdir(source)
for(const group of more?['development','extended']:['development']){
 process.argv=[process.execPath,'career.mjs','combined',raw,raw,group]
 await import(pathToFileURL(resolve('tests/survival/career.mjs')).href+'?'+group)
}
