// Run on the reviewed F06 baseline with Node 24. Synthetic data only.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const base=resolve('.')
const load=file=>import(pathToFileURL(resolve(base,file)).href)
const {prepareFrontier}=await load('src/frontier.ts')
const {command,tick,player}=await load('src/engine.ts')
const {encode,decode}=await load('src/persistence/codec.ts')
const {affinityOf,equipped}=await load('src/extensions.ts')
const hash=s=>createHash('sha256').update(s).digest('hex')
const html=['index.html','Standard.html'].map(file=>{
 const raw=readFileSync(resolve(base,file));return {file,bytes:raw.length,sha256:hash(raw)}
})
assert.equal(html[0].sha256,'46ad5d70dfd1b6c463672a55bd4709c22b902f57623fd86f28dbc32bfb616807')
assert(html[1].bytes<=512000)
const rows=[]
for(const size of [128,256,1000])for(const placement of ['legacy','encounters'])
for(const shared of [false,true])for(const race of [0,1]){
 const d=prepareFrontier(21,size,'Rowan',race,0,shared,placement)
 while(!d.stage.slice()){}
 const w=d.finish(),h=player(w)
 assert.equal(h.race,race)
 const roster=w.heroes.map(x=>[x.id,x.name,x.race,x.mode,x.owned])
 const original=affinityOf(w,h).id
 assert(command(w,h,'attune-wob.moonrise:lunar'))
 assert(command(w,h,'equip-wob.moonrise:gleam'))
 assert.equal(affinityOf(w,h).id,'wob.moonrise:lunar')
 assert.equal(equipped(w,h).power,2)
 const save=await encode(w),m=JSON.parse(save).manifest
 const copy=await decode(save)
 assert.equal(await encode(copy),save)
 assert.equal(m.schemas.simulation,4)
 function step(v){return tick(v,{},shared?new Map([[4,{}]]):new Map())}
 for(let i=0;i<40;i++)assert.deepEqual(step(w),step(copy))
 const end=await encode(w)
 assert.equal(end,await encode(copy))
 rows.push({size,placement,shared,race,roster,original,ruleset:m.ruleset,schema:m.schemas.simulation,bytes:Buffer.byteLength(save),initial:hash(save),end:hash(end)})
}
assert.deepEqual(rows,JSON.parse(readFileSync('tests/runes/baseline.json')).rows)
console.log('24 legacy cases, 960 replay ticks',html)
