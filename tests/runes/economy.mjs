// Each row receives a fresh world. The other controller stays idle.
import {hear} from './watch.mjs'
import {listen} from '../forge/ledger.mjs'
import {engine} from '../forge/control.mjs'
import assert from 'node:assert/strict'
const e=await engine('.')
const {options,canStudy}=await import('../../src/runes.ts')
const seed=Number(process.argv[2])
assert(seed>=301&&seed<=324)
async function run(kind,style,race,seat,rank){
 const strict=style!=='ordinary'
 const guest=seat===2
 const draft=e.prepareFrontier(seed,256,'Rowan',race,0,!!seat,'encounters',strict,0)
 while(!draft.stage.slice()){}
 const w=draft.finish(),h=w.heroes[guest?3:0],r=w.regions[1],sites=e.ground(r).sites
 const tick=a=>e.tick(w,guest?{}:a,seat?new Map([[4,guest?a:{}]]):undefined)
 const site=id=>sites.find(p=>p.id==='wob.frontier:'+id)
 if(rank){
  h.ore=9
  for(let i=0;i<3;i++)assert(e.command(w,h,'forge'))
 }
 if(kind==='delay')for(let t=0;t<3000;t++)tick({})
 while(h.regionId!==r.id&&w.tick<3200)tick({travel:r.id})
 assert.equal(h.regionId,r.id)
 const [spot,mode]=kind.split('/')
 if(mode){
  const dest=spot==='road'?{x:36,y:8}:site(spot)
  for(let t=0;t<1500&&e.dist(h,dest);t++)tick(spot==='road'?{dx:1}:{goal:dest})
  assert.equal(e.dist(h,dest),0)
 }
 const patrol=[site('bridge-0'),site('pass-0')],from={...h}
 const record={seed,kind,style,race:h.race,seat,rank,start:w.tick,xp:0,earned:0,gold:0,wounds:0,casts:0,contact:0,damage:0,spent:0,idle:0,laps:0,first:null,camp:null,visits:{},rewards:[],promotions:[]}
 const credited=new Set()
 hear((action,a,seq,n)=>{
  if(a.id!==h.id)return
  if(action==='cast'){record.casts++;record.spent+=n}
  if(action==='hit')record.damage+=n
  if(action==='credit'){
   assert(!credited.has(seq));credited.add(seq)
   record.contact++;record.first??=w.tick+1
  }
 })
 listen((act,state,place,a,before,prior,value,b,expected)=>{
  if(a.id!==h.id)return
  if(act==='wound')record.wounds+=before
  if(act!=='reward')return
  const credit=Number(a.kills%2===0)+(b.boss?2:0)
  assert.equal(a.ore-before,credit);assert.equal(a.gold-prior,expected)
  record.earned+=credit;record.gold+=expected;record.xp+=value
  record.visits[b.id]=(record.visits[b.id]||0)+1
  record.rewards.push([state.tick,b.id,value,credit,expected])
 })
 let target
 const sight=b=>{
  const d=e.dist(h,b)
  if(d>6)return false
  for(let i=1;i<=d;i++)if(!e.clear(r,{x:Math.round(h.x+(b.x-h.x)*i/d),y:Math.round(h.y+(b.y-h.y)*i/d)}))return false
  return true
 }
 for(let t=0;t<6000;t++){
  const a={attack:mode!=='idle'}
  if(e.atCamp(r,h))record.camp??=t
  if(!mode){
   if(kind!=='hunt')a.goal=patrol[record.laps%2]
   if(kind!=='loop'){
    if(kind==='hunt'||t%5===0)target=r.beasts.filter(b=>!b.spawn&&(kind==='hunt'||sight(b))).sort((a,b)=>e.dist(h,a)-e.dist(h,b))[0]
    if(target&&!target.spawn&&(kind==='hunt'||sight(target)))a.prey=target.id
   }
   if(style==='trained'&&h.points){
    const n=options(h).find(n=>canStudy(h,n))
    if(n){
     assert(e.command(w,h,'learn:'+n.id))
     assert(e.command(w,h,'slot:'+(n.kind==='passive'?3:h.build.slots.indexOf(''))+':'+n.id))
     record.promotions.push([t,n.id])
    }
   }
   if(['signature','trained'].includes(style)&&t%5===0&&h.soul.shared<=w.tick&&h.soul.channel>=20&&r.beasts.some(b=>!b.spawn&&e.dist(h,b)<=4)){
    const slot=t/5%4
    if(slot<3&&h.build.slots[slot]){a.slot=slot;a.expected=h.build.slots[slot]}
    else a.burst=true
   }
  }
  const {x,y}=h
  tick(a)
  if(x===h.x&&y===h.y)record.idle++
  if(a.goal&&!e.dist(h,a.goal))record.laps++
 }
 let xp=h.xp-from.xp
 for(let i=from.level;i<h.level;i++)xp+=e.needed({level:i})
 assert.equal(xp,record.xp);assert.equal(record.gold,h.gold-from.gold)
 assert.equal(record.rewards.length,h.kills-from.kills);assert.equal(record.earned,h.ore-from.ore)
 console.log(JSON.stringify({...record,kills:h.kills-from.kills,ore:h.ore,level:h.level,falls:h.falls-from.falls,potions:h.potions,
  maxSlot:Math.max(0,...Object.values(record.visits)),uncredited:record.casts-record.contact}))
}
for(const style of ['ordinary','basic','signature','trained']){
 const simple=['ordinary','basic'].includes(style)
 for(const kind of ['hunt','sighted','loop','delay'])await run(kind,style,0,0,0)
 for(const seat of [0,1,2])await run('sighted',style,seat===2?0:1,seat,3)
 if(simple)for(const place of ['road','vale-gate','ash-camp','elm-camp'])for(const mode of ['hold','idle'])await run(place+'/'+mode,style,0,0,0)
}
