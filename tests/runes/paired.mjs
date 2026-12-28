import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {engine} from '../forge/control.mjs'
import {start} from './world.mjs'
import {tick} from '../../src/engine.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
const root=process.argv[2],r1=await engine(root)
for(let seed=2101;seed<=2124;seed++){
 const w=start(seed%2,false,seed,256)
 tick(w,{burst:true,aim:{dir:1}})
 assert(w.heroes[0].soul.pending)
 const raw=await encode(w)
 await assert.rejects(r1.decode(raw))
 const copy=await decode(raw)
 for(let t=1;t<=600;t++){
  const a={attack:true,burst:t%37===0,aim:{dir:t%4}}
  assert.deepEqual(tick(w,a),tick(copy,a))
 }
 assert.equal(await encode(w),await encode(copy))
 console.log(JSON.stringify({seed,ticks:600,bytes:Buffer.byteLength(raw),legacyRefused:true}))
}
const results=[]
for(const size of [128,256,1000])for(const roster of [4,10,12]){
 const list=['base','ordinary','strict'].map(mode=>JSON.parse(execFileSync(process.execPath,[
  '--expose-gc','tests/runes/rosters.mjs',mode==='base'?root:'.',size,roster,mode])))
 const [old,current,strict]=list
 for(const k of ['startHash','endHash'])assert.equal(old[k],current[k])
 const extra=strict.saveBytes-current.saveBytes
 if(roster===10)assert(extra<=12288)
 const ratio=list.slice(1).map(r=>r.timingMs.p50/old.timingMs.p50)
 results.push(ratio)
 console.log(JSON.stringify({list,extra,ratio}))
}
const [ordinary,strict]=[0,1].map(k=>results.map(t=>t[k]).sort((a,b)=>a-b)[4])
console.log(JSON.stringify({ordinary,strict}))
assert(ordinary<=1.25,'Matched median overhead')
