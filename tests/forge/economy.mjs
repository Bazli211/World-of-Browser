// One seed per invocation, no randomness or inventory grants. Compare entire output files.
import {engine,sha} from './control.mjs'
import {legacy} from './compare.mjs'
import {listen,track} from './ledger.mjs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import reed from '../../content/packs/reedwater.json' with {type:'json'}
const e=await engine(process.argv[2]),seed=Number(process.argv[3])
const rank=h=>h.reinforcement??h.blade,log=row=>console.log(JSON.stringify(row))
function newBasin(race=0,element=0,seats=false){
  const d=e.prepareFrontier(seed,256,'Rowan',race,element,seats)
  while(!d.stage.slice()){}
  return d.finish()
}
function clear(h,b,r){
  const n=e.dist(h,b)
  if(n>6)return false
  for(let i=1;i<=n;i++)if(!e.clear(r,{x:Math.round(h.x+(b.x-h.x)*i/n),y:Math.round(h.y+(b.y-h.y)*i/n)}))return false
  return true
}
function measure(kind,race=0,seat=0){
  const shared=!!seat,guest=seat===2,w=newBasin(race,shared?1:0,shared)
  const r=w.regions[1],h=w.heroes[guest?3:0],sites=e.ground(r).sites
  const find=id=>sites.find(s=>s.id==='wob.frontier:'+id)
  const home=e.camp(r,h.homeCamp),patrol=[find('bridge-0'),find('pass-0')]
  const step=cmd=>e.tick(w,guest?{}:cmd,shared?new Map([[4,guest?cmd:{}]]):undefined)
  while(h.regionId!==r.id&&w.tick<160)step({travel:r.id})
  assert.equal(h.regionId,r.id)
  const [spot,mode]=kind.split('/'),fixed=!!mode,road=spot==='road'
  const dest=road?{x:36,y:8}:find(spot)
  if(fixed){
    assert(dest)
    while(e.dist(h,dest)&&w.tick<1500)step(road?{dx:1}:{goal:dest})
    assert(!e.dist(h,dest))
  }
  const start=w.tick,visits={},duration=kind==='surplus'?60000:6000
  let gain=0,earned=0,sold=0,buys=0,gold=0,wounds=0,away=0,laps=0,back=false,retargets=0,target
  const hits=[],sales=[],points=[null,null,null],order=[],time=[0,0,0,0]
  const initial={gold:h.gold,kills:h.kills,ore:h.ore,falls:h.falls,rank:rank(h),level:h.level,xp:h.xp}
  const fx=createHash('sha256')
  listen((act,state,place,a,before,previous,value,b,expected)=>{
    if(a.id!==h.id)return
    const hLive=a
    if(act==='wound')wounds+=before
    if(act!=='reward')return
    const n=Number(hLive.kills%2===0)+(b.boss?2:0)
    assert.equal(hLive.ore-before,n)
    assert.equal(hLive.gold-previous,expected)
    gain+=value;earned+=n;gold+=expected
    visits[b.id]=(visits[b.id]??0)+1
    hits.push([state.tick-start,b.id,value,n,expected])
  })
  const limited=kind==='sighted',loop=kind==='loop',visible=kind==='visible'
  const trade=kind==='tonics'||kind==='sell'
  for(let i=0;i<duration;i++){
    const at=e.atCamp(r,h)
    if(!at)away++
    const trigger=kind==='rush'||trade?3:kind==='bank'||limited||kind==='surplus'?9:Infinity
    if((trade||rank(h)<3)&&h.ore>=trigger)back=true
    const cmd={attack:mode!=='idle'}
    if(back&&at){
      if(trade){
        if(kind==='tonics'&&h.gold>=6&&h.potions<5){assert(e.command(w,h,'buy'));buys++}
        else if(h.ore){assert(e.command(w,h,'sell'));sold++}
        sales.push([i,h.ore,h.gold,h.potions])
        back=h.ore>0||kind==='tonics'&&h.gold>=6&&h.potions<5
      }else{
        assert(e.command(w,h,'forge'))
        order.push([i,rank(h),h.ore])
        back=h.ore>=3&&rank(h)<3
      }
    }else if(back)cmd.goal=home
    else if(!fixed){
      if(visible||loop||limited)cmd.goal=patrol[laps%2]
      if(!loop){
        if(!limited||i%5===0){
          const b=r.beasts.filter(b=>!b.spawn&&(limited?clear(h,b,r):!visible||e.dist(h,b)<=6))
            .sort((a,b)=>e.dist(h,a)-e.dist(h,b))[0]
          if(b&&target!==b)retargets++
          target=b
        }
        if(target&&!target.spawn&&(!limited||clear(h,target,r)))cmd.prey=target.id
        if(limited&&h.hp<60&&h.potions)e.command(w,h,'drink')
      }
    }
    time[rank(h)]++
    const effects=step(cmd)
    if(effects.length)fx.update(JSON.stringify([i,effects]))
    if(cmd.goal===patrol[laps%2]&&!e.dist(h,cmd.goal))laps++
    for(let j=0;j<3;j++)if(earned>=3*(j+1))points[j]??=i+1
  }
  listen()
  let xp=h.xp-initial.xp
  for(let n=initial.level;n<h.level;n++)xp+=e.needed({level:n})
  assert.equal(gain,xp)
  assert.equal(h.kills-initial.kills,hits.length)
  assert.equal(h.ore,initial.ore+earned-3*order.length-sold)
  assert.equal(h.gold,initial.gold+gold+4*sold-6*buys)
  log({seed,kind,race,seat,start,duration,xp,kills:hits.length,level:h.level,ore:h.ore,earned,points,rank:rank(h),gold:h.gold,
    falls:h.falls-initial.falls,hp:h.hp,wounds,away,laps,retargets,maxSlot:Math.max(0,...Object.values(visits)),sold,buys,
    time,order,sales,hits,world:sha(JSON.stringify(legacy(w))),effects:fx.digest('hex')})
}
if(seed<=222){
  for(const mode of ['idle','hold'])measure('road/'+mode)
}else{
  for(const kind of ['loop','visible','hunt','sighted','bank','rush','sell','tonics'])measure(kind)
  for(const where of ['vale-gate','ash-camp','elm-camp'])for(const mode of ['idle','hold'])measure(where+'/'+mode)
  if(seed%3===1){
    if(seed===301&&process.argv[2]!=='.rc1')measure('surplus')
    measure('sighted',1)
    for(const seat of [1,2])measure('sighted',0,seat)
  }
  for(const kind of ['Reedwater','Basin']){
    const race=(seed-301)%2,affinity=Math.floor((seed-301)/2)%4
    const w=kind==='Basin'?newBasin(race,affinity):e.createWorld(seed,'Rowan',race,affinity)
    if(kind==='Reedwater')e.install(w,reed)
    assert(e.switchHero(w,{name:'Sky',race:1-race,affinity:1},'auto'))
    const row=track(e,w)
    for(let n=0;n<12000;n++)row.step()
    const {transactions,actors,effects}=row.finish()
    log({kind,seed,race,affinity,actors,transactions,effects,world:sha(JSON.stringify(legacy(w)))})
  }
}
