// Write only synthetic evidence. No browser profiles or user saves are read.
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {basin} from '../../tests/persistence/world.mjs'
import {decode,encode} from '../../src/persistence/codec.ts'
import {tick} from '../../src/engine.ts'
import {closeCrossings} from '../../src/generated.ts'
import {editSurface} from '../../src/persistence/surface.ts'
import assert from 'node:assert/strict'
const dir=resolve(process.argv[2]||'out/persistence')
mkdirSync(dir,{recursive:true})
const refs=JSON.parse(readFileSync('tests/persistence/frozen/gate.json'))
const results=[]
for(const ref of refs){
  const {w,p}=basin(ref.seed)
  while(w.tick<ref.at)tick(w)
  const raw=await encode(w),v=await decode(raw)
  const journey=[]
  if(ref.seed===1)writeFileSync(resolve(dir,'Arden-200.json'),raw)
  while(v.heroes[0].regionId!==p.id&&v.tick<400){
    const h=v.heroes[0]
    journey.push({tick:v.tick,region:h.regionId,x:h.x,y:h.y,next:h.journey,goal:h.exploration.target,review:h.nextTrip})
    assert.deepEqual(tick(v),tick(w))
    assert.equal(JSON.stringify(v),JSON.stringify(w))
  }
  assert.equal(v.tick,ref.normalEntry)
  const h=v.heroes[0]
  journey.push({tick:v.tick,region:h.regionId,x:h.x,y:h.y,next:h.journey,goal:h.exploration.target,review:h.nextTrip})
  results.push({seed:ref.seed,saved:ref.at,firstOriginalDifference:ref.firstMoveDifference,originalEntry:ref.replacedEntry,
    uninterruptedEntry:ref.normalEntry,restoredEntry:v.tick,delayRemoved:ref.replacedEntry-v.tick,journey})
}
writeFileSync(resolve(dir,'arden.json'),JSON.stringify(results,null,2))
const {w,r,p}=basin(21,1000,1000)
const bridge=p.sites.find(s=>s.kind==='bridge')
closeCrossings(w,r,[bridge.id])
for(let x=1;x<40;x++)if(p.read(x,4)==='.'){
  editSurface(w,r,[{x,y:4,tile:':'}])
  break
}
const raw=await encode(w)
assert.equal(await encode(await decode(raw)),raw)
writeFileSync(resolve(dir,'Basin-million.json'),raw)
