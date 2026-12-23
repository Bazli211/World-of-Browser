import {reference as old,oldStorage,previous,previousStorage,release,releaseStorage} from './civ-reference.mjs'
import {old as rc2,storage as rc2Storage} from './terrain/reference.mjs'
import * as current from '../src/engine.ts'
import {decode} from '../src/storage.ts'
import {bundled} from '../src/regions.ts'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
const clock=()=>performance.now(),json=JSON.stringify,bytes=w=>Buffer.byteLength(json(w))
function stats(v){
  const sorted=v.slice().sort((a,b)=>a-b)
  return [.5,.95,.99,1].map(n=>+sorted[Math.ceil(v.length*n)-1].toFixed(5))
}
function scenario(engine,seed,extra=false,hosted=false){
  const w=engine.createWorld(seed,'Rowan',0,0)
  engine.install(w,bundled)
  const append=(name,race)=>assert.ok(engine.switchHero(w,{name,race,affinity:race},'auto'))
  if(extra){append('Ari',0);append('Kit',1)}
  if(hosted)append('Mira',1)
  if(extra||hosted)assert.ok(engine.switchHero(w,{id:1},'auto'))
  return w
}
const engines={baseline:old,matched:old,previous,release,rc2,candidate:current}
const loaders=new Map([[old,oldStorage.decode],[previous,previousStorage.decode],
  [release,releaseStorage.decode],[rc2,rc2Storage.decode],[current,decode]])
const buckets={}
for(let round=0;round<=5;round++){
  const order=Object.keys(engines)
  if(round%2)order.reverse()
  for(const key of order){
    const engine=engines[key]
    const w=scenario(engine,round+1,key==='matched')
    for(let i=0;i<2400;i++)engine.tick(w)
    assert.equal(w.heroes.length,key==='baseline'?3:5)
    const samples=buckets[key]??={ordinary:[],boundary:[],reload:[],batch:[],runs:[]}
    const means=[]
    for(let i=0;i<120;i++){
      const t=clock()
      for(let j=1;j<=100;j++){
        const start=clock();engine.tick(w)
        const dt=clock()-start
        if(round)(w.tick%600?samples.ordinary:samples.boundary).push(dt)
      }
      const elapsed=(clock()-t)/100
      const start=clock();loaders.get(engine)(json(w))
      const load=clock()-start
      if(round){samples.reload.push(load);samples.batch.push(elapsed);means.push(elapsed)}
    }
    if(round)samples.runs.push(stats(means)[0])
  }
}
const result={}
for(const [key,values] of Object.entries(buckets)){
  const {runs,...v}=values
  result[key]={runs,...Object.fromEntries(Object.entries(v).map(([k,x])=>[k,stats(x)]))}
}
for(const engine of [old,previous,release,current]){
  const w=scenario(engine,7,false,true),guests=new Map([[4,{}]])
  for(let i=0;i<12000;i++)engine.tick(w,{},guests)
  const guest=structuredClone(w)
  guest.heroes[0].mode='auto';guest.heroes[3].mode='active'
  const raws=[w,guest].map(json)
  const latency=raws.map(raw=>{
    const loads=[]
    for(let i=0;i<110;i++){
      const t=clock();loaders.get(engine)(raw)
      if(i>=10)loads.push(clock()-t)
    }
    return stats(loads)
  })
  const gzip=raws.map(raw=>gzipSync(raw,{level:1}).length)
  result[engine===release?'hostRelease':engine===old?'hostBefore':engine===previous?'hostPrevious':'hostAfter']={heroes:w.heroes.length,chars:raws[0].length,bytes:bytes(w),
    political:w.civ?bytes(w.civ):0,captains:w.civ?bytes(w.heroes.slice(4)):0,
    uncompressedPerSecond:Math.ceil((bytes(w)+bytes(guest))/.095),
    payloadPerSecond:Math.ceil((engine===current||engine===release?gzip[0]+gzip[1]:bytes(w)+bytes(guest))/.095),latency}
}
console.log(process.version,json(result))
assert.ok(result.candidate.ordinary[1]<1&&result.candidate.boundary[1]<5)

const overhead=key=>100*(result.candidate.batch[0]/result[key].batch[0]-1)
console.log('Five-run median overhead (%) against matched v0.4.1, v0.5.1 and RC2',
  ...['matched','release','rc2'].map(k=>overhead(k).toFixed(2)))
assert.ok(result.candidate.batch[0]<=result.matched.batch[0]*1.25,'Exceeded 25% matched-roster overhead')
