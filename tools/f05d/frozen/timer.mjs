// Run from the root of the reviewed C2 checkout using Node 24.
// In-memory reproduction only. Compare default scheduling to a one-time
// change to the same retired Explorer's nextTrip deadline on entry.
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const src=name=>import(pathToFileURL(resolve('src',name+'.ts')))
const {landscape}=await src('landscape')
const {stageRegion}=await src('generated')
const {createWorld,install,switchHero,tick}=await src('engine')
const {bundled}=await src('regions')
const results=[]
for(const seed of [...Array.from({length:24},(_,i)=>i+1),20261224,4294967294]){
  const p=landscape(seed)
  for(const [x,delay] of [[100,0],[200,0],[200,100]]){
    const w=createWorld(seed,'Arden',0,0),map=structuredClone(bundled)
    map.id='wob.frontier'
    map.region={id:p.id,name:'Basin',biome:'forest',capacity:16,width:40,height:20,
      camps:[{x:5,y:10},{x:29,y:10}],species:[],pool:['wob.base:mossling','wob.base:nightwing','wob.base:briar-wolf'],
      layout:Array.from({length:20},(_,i)=>i===0||i===19?'#'.repeat(40):'#'+'.'.repeat(38)+'#')}
    const old=install(w,map)
    const objective={x,y:8}
    const d=stageRegion(w,old,{...p,objective},true)
    while(!d.slice()){}
    const r=d.commit()
    for(let j=p.entry.x;j<=x;j++)assert.equal(p.read(j,8),':')
    for(const hero of w.heroes.slice(1))hero.mode='dormant'
    for(const a of w.regions)for(const b of a.beasts)Object.assign(b,{hp:0,spawn:100000})
    assert.ok(switchHero(w,{name:'Kara',race:1,affinity:1},'auto'))
    const h=w.heroes[0]
    let entered=0,deadline=0,furthest=0,arrival=0,returnOrder=0,returned=0,turn=null
    while(w.tick<2000){
      const prior=h.regionId,from={x:h.x,y:h.y}
      tick(w)
      if(h.regionId!==r.id){
        if(entered){returned=w.tick;break}
        continue
      }
      if(!entered){
        entered=w.tick
        h.nextTrip+=delay
        deadline=h.nextTrip
      }
      if(prior===r.id){
        assert.ok(Math.abs(from.x-h.x)+Math.abs(from.y-h.y)<=1)
        if(h.journey&&!returnOrder){returnOrder=w.tick;turn=from}
      }
      assert.equal(h.y,8)
      furthest=Math.max(furthest,h.x)
      if(h.x===x)arrival||=w.tick
    }
    assert.ok(entered&&returned&&!h.falls)
    const row={seed,objective,delay,entered,deadline,furthest,arrival,returnOrder,turn,returned}
    results.push(row)
    console.error(JSON.stringify(row))
  }
}
console.log(JSON.stringify(results,null,2))
