import {legacy as asOld,historical} from '../forge/compare.mjs'
// A second check in addition to tests/reach/replay.mjs. Here the first
// branch is generated Basin, both seats receive explicit inputs, and every
// reload rebuilds a detached generated world from the portable file.
import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {createWorld,install,switchHero,command,tick} from '../../src/engine.ts'
import {bundled,ground,reader,live} from '../../src/regions.ts'
import {stagePack} from '../../src/storage.ts'
import {stageRegion,closeCrossings} from '../../src/generated.ts'
import {landscape} from '../../src/landscape.ts'
import {roundTrip} from './round-trip.mjs'
import moon from '../../content/packs/moonrise.json' with {type:'json'}
import way from '../../content/packs/wayfarer.json' with {type:'json'}

function prepare(seed){
  const p=landscape(seed,128,128),pack=structuredClone(bundled)
  pack.id='wob.frontier'
  pack.region={id:p.id,name:'Basin',biome:'forest',capacity:16,width:40,height:20,
    camps:[{x:5,y:10},{x:29,y:10}],species:[],pool:['wob.base:mossling','wob.base:nightwing','wob.base:briar-wolf'],
    layout:Array.from({length:20},(_,i)=>i===0||i===19?'#'.repeat(40):'#'+'.'.repeat(38)+'#')}
  pack.link.exit={x:10,y:10}
  let w=createWorld(seed,'Tyr',seed%2,seed%4)
  install(w,pack);install(w,bundled)
  w=stagePack(stagePack(w,moon),way)
  assert.ok(switchHero(w,{name:'Mira',race:1-seed%2,affinity:(seed+1)%4},'auto'))
  assert.ok(switchHero(w,{id:1},'auto'))
  for(const i of [0,3]){
    const h=w.heroes[i]
    Object.assign(h,{level:12,points:11,mastery:12})
    assert.ok(command(w,h,'fury'))
    for(const node of ['lance','wave','edge','storm'])assert.ok(command(w,h,'learn:wob.base:'+node))
    for(const [slot,node] of ['lance','wave','storm','edge'].entries())assert.ok(command(w,h,'slot:'+slot+':wob.base:'+node))
  }
  const stage=stageRegion(w,w.regions[1],p,true)
  while(!stage.slice()){}
  const r=stage.commit()
  const spans=p.sites.filter(s=>s.kind==='bridge'&&!live(r).some(b=>b.y===s.y&&Math.abs(b.x-s.x)<=1))
  closeCrossings(w,r,spans.slice(0,seed%4).map(s=>s.id))
  return w
}
function action(w,i,t){
  const h=w.heroes[i],r=w.regions.find(a=>a.id===h.regionId)
  const target=w.regions[[1,0,2,0][(Math.floor(t/150)+(i?2:0))%4]]
  const move=r===target?{prey:(w.seed+t%61)%r.beasts.length}:{travel:target.id}
  return {...move,attack:true,slot:(t+i)%3,burst:t%11===0}
}
test('E6 both seats and all ordered effects agree for 19,200 generated steps and 192 portable reloads',async()=>{
  const rows=[]
  let steps=0,reloads=0,kills=0,visits=0
  for(let seed=25;seed<=40;seed++){
    const control=prepare(seed),hash=createHash('sha256')
    let restored=prepare(seed)
    const entered=new Set()
    for(let t=0;t<1200;t++){
      const a=action(control,0,t),b=action(control,3,t)
      const fx=tick(control,{...a},new Map([[4,{...b}]]))
      if(t%67===0)ground(restored.regions[1]).router.evict()
      const observed=tick(restored,a,new Map([[4,b]]))
      assert.deepEqual(observed,fx,'effects at seed '+seed+' step '+t)
      const raw=JSON.stringify(control)
      assert.equal(JSON.stringify(restored)===raw,true,'world at seed '+seed+' step '+t)
      steps++
      hash.update(JSON.stringify(fx))
      for(const i of [0,3])if(control.heroes[i].regionId===control.regions[1].id)entered.add(i)
      if(t%100===99){
        const source=restored.regions[1][reader]
        restored=await roundTrip(restored)
        assert.notEqual(restored.regions[1][reader],source)
        assert.equal(JSON.stringify(restored)===raw,true,'reload at seed '+seed+' step '+t)
        reloads++
        hash.update(JSON.stringify(asOld(control)))
      }
    }
    assert.equal(entered.size,2)
    const seats=[control.heroes[0],control.heroes[3]]
    const row={seed,kills:seats[0].kills+seats[1].kills,visits:seats[0].visits+seats[1].visits,
      closed:control.regions[1].roadblocks?.length??0,digest:hash.digest('hex')}
    kills+=row.kills;visits+=row.visits
    rows.push(row)
  }
  // Frozen separately on D.1-F a89bec7 using its engine and no reloads.
  // This covers every ordered effect list, 192 worlds and per-seed outcomes.
  assert.deepEqual([steps,reloads,kills,visits],[19200,192,1558,256])
  assert.equal(createHash('sha256').update(JSON.stringify(rows)).digest('hex'),
    '367f5cc57c31f6d7c5f1d9e2e55306b28d64ae24fb4d1d0765936e8883f2b8db')
  console.log('E6 two-seat continuation',JSON.stringify({steps,reloads,kills,visits,rows}))
})
