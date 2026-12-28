import {legacy} from '../../tests/forge/compare.mjs'
// Local paired measurements from a pinned checkout. No machine-specific gate.
// Only fixed-step work is timed. Validate complete worlds outside the timers.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {tick} from '../../src/engine.ts'
import {start,actions,cache} from '../f05c/fixture.mjs'
const ref=async file=>import(pathToFileURL(resolve(process.env.WOB_C2||'.c2',file)))
// Authored fixtures on 415de4a, ordered by the four seeds below. CI replays
// these even on shallow clones. Paired runs also check the original engine.
const expected={
  "four": [
    "c9d18b9b16cb6dd87fed63c898a71b6478b3d5e309e3eeff50e342634db1be1a",
    "baddeb21d77bff58f8b1e7c164f9cfb9c126ea5042bf3040d50079ad27d01f26",
    "a60a8eeac07e25e7ede0267beaf30adac4f023ccc5555795204c303f1c1b7d85",
    "8d52292d1d7a996fc992875f284ee8422be3db035e30178dc0eebc96b4632e6f"
  ],
  "ten": [
    "8d575a859db57e683309b666358c2b47feba03124f76342ee2238b9f1227edec",
    "b539f8228a54c88a5511ac9438d6bffa3a065024998cc8400086966e6e9ccb4e",
    "69ecb4ba550e4214d59c96be3f020dccc6762be0e62dc7e241b60e74dbcaa053",
    "c2e6495e624030155046cf511cf7e0113c245844d59d475965a067104a2975e1"
  ],
  "twoSeats": [
    "f611898efb3b9a05c51711c1e851137410a18320704f450c0d3d320cd19fc5f7",
    "e1b741352dbf9d6d7f8e38e44a98471bf2e6a53cd6ed5c350974ba9d1a52e7b9",
    "e60370b76c680d16f8c8fa59ec3e9f5eff4c4908423676653b5cccb31f73f383",
    "af2f3f009056576fb92d8b0ecc20b3716936406aa80fd77f78506419ddc0aa22"
  ]
}
const replay=process.argv.includes('--replay')
const baseline=replay?null:await ref('tools/f05c/fixture.mjs')
const engines=[replay?null:(await ref('src/engine.ts')).tick,tick]
const caches=[baseline?.cache,cache]
function stats(samples){
  samples.sort((a,b)=>a-b)
  return Object.fromEntries([50,95,99,100].map(p=>['p'+p,+samples[Math.ceil(samples.length*p/100)-1].toFixed(6)]))
}
const results=[]
for(const roster of ['four','ten','twoSeats']){
  const slots=[0,1].map(()=>({ordinary:[],day:[],digests:[]}))
  for(const [i,seed] of [7,31,47,83].entries()){
    const initial=start(seed,roster)
    if(baseline)assert.deepEqual(legacy(initial),baseline.start(seed,roster))
    for(const impl of replay?[1]:[i%2,1-i%2]){
      const w=structuredClone(impl?initial:legacy(initial)),row=slots[impl]
      caches[impl](w,'warm')
      const hash=createHash('sha256')
      for(let j=0;j<(i?6000:600);j++){
        const [cmd,guest]=actions(w,roster)
        const t=performance.now()
        const fx=engines[impl](w,cmd,guest)
        const elapsed=performance.now()-t
        if(i)(w.tick%600?row.ordinary:row.day).push(elapsed)
        hash.update(JSON.stringify(fx))
        if(w.tick%100===0)hash.update(JSON.stringify(legacy(w)))
      }
      const digest=hash.digest('hex')
      assert.equal(digest,expected[roster][i],roster+' '+seed)
      row.digests.push(digest)
    }
  }
  for(const [i,row] of slots.entries())if(row.digests.length)results.push({roster,version:i?'D7':'C2',
    ordinary:stats(row.ordinary),day:stats(row.day),ordinaryN:row.ordinary.length,dayN:row.day.length,digests:row.digests})
}
if(replay)console.log('D7 matched C2 on 55800 authored steps, 558 world checkpoints and all effect lists')
else console.log(JSON.stringify({runtime:process.version,results},null,2))
