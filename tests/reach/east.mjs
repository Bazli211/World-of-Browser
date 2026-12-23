// A scoped F05-D control, one out-and-back trip per autonomous retiree.
// The only command is retirement. No movement inputs, teleports or added gates.
import assert from 'node:assert/strict'
import {createWorld,install,switchHero,tick} from '../../src/engine.ts'
import {stageRegion} from '../../src/generated.ts'
import {tile} from '../../src/regions.ts'
import pack from '../../content/packs/reedwater.json' with {type:'json'}

function trip(seed,sealed){
  const w=createWorld(seed,'Arden',0,0),original=install(w,pack)
  const rows=original.terrain.map(r=>[...r]),objective={x:76,y:24}
  if(sealed)for(const [x,y] of [[76,23],[76,25],[75,24],[77,24]])rows[y][x]='#'
  const draft=stageRegion(w,original,{version:1,seed:original.seed,revision:1+Number(sealed),
    width:80,height:48,entry:pack.link.entry,sites:[],objective,
    read:(x,y)=>rows[y][x],
    page:(cx,cy)=>Uint8Array.from({length:1024},(_,i)=>rows[cy*32+(i>>5)]?.[cx*32+i%32]?.charCodeAt(0)??0)
  },true)
  while(!draft.slice()){}
  const r=draft.commit()
  assert.ok(switchHero(w,{name:'Kara',race:0,affinity:1},'auto'))
  const h=w.heroes[0]
  let crossed=false,arrival=0,entered=0,returned=0,stationary=0,stuck=0,failed=0,far=0
  const start=performance.now()
  while(w.tick<2400){
    const x=h.x,y=h.y,prior=h.regionId,falls=h.falls
    tick(w)
    if(h.regionId!==r.id){
      if(entered){returned=w.tick;break}
      continue
    }
    entered||=w.tick
    far=Math.max(far,h.x)
    crossed||=tile(r,h)==='='
    if(h.x===objective.x&&h.y===objective.y)arrival||=w.tick
    if(h.x===x&&h.y===y&&prior===r.id){
      if(++stationary>24)stuck++
      if(!sealed&&!arrival&&w.tick%3===0&&h.move<=w.tick&&w.tick<h.nextTrip)failed++
    }else{
      if(prior===r.id&&h.falls===falls)assert.equal(Math.abs(x-h.x)+Math.abs(y-h.y),1)
      stationary=0
    }
  }
  const ms=(performance.now()-start)/w.tick
  return {seed,sealed,ticks:w.tick,entered,far,crossed,arrival,returned,failed,stuck,deaths:h.falls,ms}
}
const results=[]
for(const sealed of [false,true])for(let seed=1;seed<=24;seed++){
  const result=trip(seed,sealed)
  results.push(result)
  console.error(seed,sealed,result.entered,result.arrival,result.returned,result.far)
}
console.log(JSON.stringify(results,null,2))
for(const r of results){
  assert.ok(r.entered&&r.returned,JSON.stringify(r))
  if(r.sealed)assert.equal(r.arrival,0)
  else assert.ok(r.crossed&&r.arrival,JSON.stringify(r))
}
