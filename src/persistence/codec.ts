// Generated checkpoints have no authority over Classic slots or a running world.
// Everything reachable from the caller is reduced to strings before the first await.
import { bounded, ensure, ground, inside, MAX_REGIONS, only, spec } from '../regions.ts'
import type { Region, World } from '../engine.ts'
import { landscape } from '../landscape.ts'
import { convertRanks } from '../reinforcement.ts'
import { fromSynthetic } from './migrate.ts'
import { skillVersion } from '../skills.ts'
import { surfaceBodies, restoreChanges } from './surface.ts'
import { stageRegion, closeCrossings } from '../generated.ts'
import { validateGenerated } from './validate.ts'
import { validateIntent } from './intent.ts'
import { validateSimulation } from './simulation.ts'

import {policy} from '../runes.ts'
import {catalogue,projection} from './souls.ts'
export const FILE_LIMIT=9000000
const utf8=new TextEncoder()
export const lengthOf=(s:string)=>utf8.encode(s).byteLength
export async function digest(s:string){
  const bytes=await crypto.subtle.digest('SHA-256',utf8.encode(s))
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
export function measure(bodies:string[]){
  ensure(Array.isArray(bodies)&&bounded(bodies.length,1,65),'Invalid file count')
  let total=0
  return bodies.map(b=>{
    ensure(typeof b==='string'&&b.length<=512000,'Oversize or missing record')
    const n=lengthOf(b)
    ensure((total+=n)<=4096000,'Checkpoint exceeds the storage budget')
    return n
  })
}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
function supported(ok:boolean,message:string){
  if(!ok)throw new DOMException(message,'NotSupportedError')
}
const encounterRules='wob.frontier:ranges-1'
function rules(regions:Region[]){
  return regions.some(r=>Object.hasOwn(r,'ranges'))?encounterRules:'Classic'
}
const hasPulse=(w:World)=>w.heroes.some(h=>h.soul?.pending&&Object.hasOwn(h.soul.pending,'latePulse'))
const schemas={simulation:4,geography:1,changes:1,politics:3,content:1}
function describe(r:Region,p:ReturnType<typeof landscape>){
  const {id,seed,version,width,height,revision,entry,sites,habitats}=p
  ensure(r.pack&&r.id===id&&r.seed===seed&&r.width===width&&r.height===height&&r.terrain.length===0,'Map identity changed')
  return {kind:'generated',id,pack:r.pack.id,packVersion:r.pack.version,generator:'wob.base:basin',
    version,seed,width,height,revision,movement:'walk4',entry,sites,habitats,camps:spec(r).camps,link:r.pack.link}
}
function descriptor(r:Region){
  const index=ground(r)
  if(!index)return {kind:'authored',id:r.id}
  const p=landscape(r.seed,r.width,r.height,r.pack!.id)
  ensure(index.ready&&index.router&&index.key===JSON.stringify([r.id,r.seed,2,0,r.width,r.height,'walk4',p.entry.x,p.entry.y]),
    'Unsupported generated map revision')
  const active=index.sites??[]
  ensure(active.length===p.sites.length&&active.every((s,i)=>{
    const t=p.sites[i]
    return s.id===t.id&&s.x===t.x&&s.y===t.y&&s.kind===t.kind&&s.name===t.name
  })&&same(index.crossings,p.sites.filter(s=>s.kind==='bridge'||s.kind==='pass')),'Changed site catalogue')
  const objective=index.objective??null
  return {...describe(r,p),objective}
}

type FileMeta={id:string,kind:string,revision:number,bytes:number,hash:string}
// Reuse only exact immutable strings from this world. A second, concurrent
// call has its own captured packet and cannot replace an earlier manifest.
const captured=new WeakMap<World,{body:string,hash:Promise<string>}[]>()
export async function encode(w:World):Promise<string>{
  ensure(w.v===4,'Expected world version 4')
  convertRanks(w)
  const pieces:string[]=[]
  const maps=w.regions.map(r=>{
    const d=descriptor(r),parts=surfaceBodies(r)
    if(!parts.length)return d
    ensure(ground(r),'Unexpected authored changes')
    pieces.push(...parts)
    return {...d,records:parts.length}
  })
  ensure(maps.some(m=>m.kind==='generated'),'Use the Classic save path for authored worlds')
  const regions=w.regions.map(({roadblocks,...body})=>body)
  const {worldId,tick,skillVersion}=w
  // Freeze all discriminators with the body, before asynchronous hashing.
  const strict=!!w.progression,paid=strict&&hasPulse(w),ruleset=rules(w.regions)
  if(strict)projection(w)
  const bodies=[JSON.stringify({...w,v:strict?5:4,regions}),JSON.stringify(maps),...pieces]
  const sizes=measure(bodies)
  const old=captured.get(w)
  const hashes=bodies.map((body,i)=>old?.[i]?.body===body?old[i]:{body,hash:digest(body)})
  const files=await Promise.all(bodies.map(async(b,i)=>({
    id:(['world','maps'][i]??'surface-'+(i-2)),kind:(['simulation','geography'][i]??'changes'),revision:1,bytes:sizes[i],hash:await hashes[i].hash
  })))
  // Cache only completed hashes. Transient crypto failures must be retryable.
  if(captured.get(w)===old)captured.set(w,hashes)
  const manifest={format:'wob-generated-1',version:1,worldId,tick,ruleset,schemas:{...schemas,skills:skillVersion},files}
  if(strict)Object.assign(manifest,{format:'wob-generated-2',version:2,schemas:{...manifest.schemas,simulation:5},progression:policy,catalogue})
  if(paid)Object.assign(manifest.schemas,{latePulse:1})
  const raw=JSON.stringify({manifest,checksum:await digest(JSON.stringify(manifest)),bodies})
  ensure(lengthOf(raw)<=FILE_LIMIT)
  return raw
}

// Reject duplicate JSON keys and non-canonical representations. Bound recursion
// before handing any data to serializers, validators or a terrain builder.
function parse(s:string){
  const data=JSON.parse(s)
  function visit(v:any,depth:number){
    ensure(depth<=48,'Record too deeply nested')
    if(v&&typeof v==='object')for(const k of Object.keys(v)){
      ensure(k!=='__proto__'&&k!=='prototype'&&k!=='constructor')
      visit(v[k],depth+1)
    }
  }
  visit(data,0)
  ensure(JSON.stringify(data)===s,'Noncanonical or duplicated JSON field')
  return data
}
// Check discriminators before enforcing the current record shape. Recovery
// must never misclassify a future, extended inventory as a damaged v1 slot.
export function recognize(m:any){
  if(!m||typeof m!=='object')throw Error('Missing manifest')
  if(m.format==='wob-generated-2'){
    const schema={...schemas,simulation:5,skills:skillVersion}
    supported(m.version===2&&same(m.progression,policy)&&m.catalogue===catalogue&&
      (same(m.schemas,schema)||same(m.schemas,{...schema,latePulse:1}))&&['Classic',encounterRules].includes(m.ruleset),'Unsupported Runescript revision')
    return false
  }
  const predecessor=m.format==='wob-generated-synthetic-0'&&m.version===0
  supported((predecessor||m.format==='wob-generated-1'&&m.version===1)&&(m.ruleset==='Classic'||!predecessor&&m.ruleset===encounterRules),'Unsupported generated save version or ruleset')
  supported([3,4].includes(m.schemas?.simulation)&&same(m.schemas,{...schemas,simulation:m.schemas.simulation,skills:skillVersion}),'Unsupported generated save schemas')
  if(Array.isArray(m.files))for(const f of m.files)
    if(f?.revision!==undefined)supported(f.revision===1,'Unsupported body revision '+f.revision)
  return predecessor
}
export type LoadOptions={signal?:AbortSignal,progress?:(done:number,total:number)=>void}
export async function decode(raw:string,options:LoadOptions={}):Promise<World>{
  options.signal?.throwIfAborted()
  ensure(typeof raw==='string'&&raw.length<=FILE_LIMIT&&lengthOf(raw)<=FILE_LIMIT,'File too large')
  const record=parse(raw)
  const predecessor=recognize(record?.manifest)
  only(record,'manifest checksum bodies')
  const {manifest:m,checksum,bodies}=record
  const strict=m.version===2
  only(m,'format version worldId tick ruleset schemas files'+(strict?' progression catalogue':''))
  const sizes=measure(bodies)
  ensure(Array.isArray(m.files)&&m.files.length===bodies.length&&sizes.length>=2,'Incomplete checkpoint')
  ensure(checksum===await digest(JSON.stringify(m)),'Damaged manifest')
  await Promise.all(m.files.map(async(f:FileMeta,i:number)=>{
    only(f,'id kind revision bytes hash')
    ensure(f.id===(['world','maps'][i]??'surface-'+(i-2))&&f.kind===(['simulation','geography'][i]??'changes')&&f.revision===1&&
      f.bytes===sizes[i]&&f.hash===await digest(bodies[i]),'Missing, damaged or incompatible body '+i)
  }))
  const w:World=parse(bodies[0]),maps=parse(bodies[1])
  ensure(w.worldId===m.worldId&&w.tick===m.tick&&w.skillVersion===skillVersion,'Inconsistent identity or schema')
  ensure(Array.isArray(w.regions)&&bounded(w.regions.length,2,MAX_REGIONS)&&Array.isArray(maps)&&maps.length===w.regions.length)
  ensure(Array.isArray(w.heroes)&&bounded(w.heroes.length,1,12)&&Array.isArray(w.addons)&&w.addons.length<=6&&w.addons.every(a=>Array.isArray(a.bosses)&&a.bosses.length<=4))
  ensure(m.ruleset===rules(w.regions),'Creature ranges do not match the ruleset')
  ensure(w.v===m.schemas.simulation,'Simulation revision mismatch')
  ensure(Object.hasOwn(w,'progression')===strict,'Progression mismatch')
  if(strict){
    ensure(hasPulse(w)===(m.schemas.latePulse===1),'Inconsistent delayed refund marker')
    w.v=4
  }
  if(predecessor)fromSynthetic(w)
  convertRanks(w)
  let total=0,done=0,cursor=2
  const plans=w.regions.map((r,i)=>{
    const d=maps[i]
    ensure(!Object.hasOwn(r,'roadblocks')&&Array.isArray(r.beasts)&&r.beasts.length<=128)
    ensure(Array.isArray(r.bolts)&&r.bolts.length<=256&&Array.isArray(r.terrain)&&r.terrain.length<=48)
    if(d.kind==='authored'){
      ensure(same(d,{kind:'authored',id:r.id})&&bounded(r.width,1,80)&&bounded(r.height,1,48))
      return
    }
    supported(!!i&&d.generator==='wob.base:basin'&&d.version===2,'Unavailable generator '+d.generator+' revision '+d.version)
    const p=landscape(d.seed,d.width,d.height,d.pack,d.version)
    const objective=d.objective
    if(objective!==null){only(objective,'x y');ensure(inside(r,objective))}
    const meta={...describe(r,p),objective}
    const count=Object.hasOwn(d,'records')?d.records:0
    ensure(bounded(count,0,32)&&cursor+count<=sizes.length,'Incomplete terrain')
    const parts=bodies.slice(cursor,cursor+count).map(parse)
    cursor+=count
    ensure(same(d,count?{...meta,records:count}:meta),'Generated descriptor or pinned map changed for '+r.id)
    const slices=2*Math.ceil(r.width/32)*Math.ceil(r.height/32)
    total+=slices
    return {terrain:objective?{...p,objective}:p,slices,parts}
  })
  ensure(total&&cursor===sizes.length,'Missing or extra generated geography')
  options.progress?.(0,total)
  let start=performance.now()
  for(const [i,plan] of plans.entries())if(plan){
    const stage=stageRegion(w,w.regions[i],plan.terrain,false,'restore')
    for(let left=plan.slices;left;left--){
      options.signal?.throwIfAborted()
      ensure(stage.slice()===(left===1),'Missing terrain page during reconstruction')
      done++
      if(!(done%16)&&performance.now()-start>=8){
        options.progress?.(done,total)
        await new Promise(resolve=>setTimeout(resolve,0))
        start=performance.now()
      }
    }
    stage.commit()
  }
  const common=strict?projection(w):w
  validateGenerated(common)
  validateSimulation(common)
  for(const [i,plan] of plans.entries())if(plan?.parts.length){
    const r=w.regions[i]
    const closed=restoreChanges(w,r,plan.terrain,plan.parts)
    if(closed.length)closeCrossings(w,r,closed)
  }
  validateIntent(w)
  options.progress?.(done,total)
  options.signal?.throwIfAborted()
  return w
}
