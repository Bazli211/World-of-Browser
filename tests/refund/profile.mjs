// Matched bodies in the actual generated world codec and transactional vault.
// Alternate version order, exclude warm-up, report elapsed time and logical bytes.
import assert from 'node:assert/strict'
import {engine,fixture,advance,hash} from './stage.mjs'
const base=await engine(process.argv[2]||'.f06'),candidate=await engine()
async function sample(m,raw){
  const w=await m.decode(raw),db=new m.MemoryStore(),v=new m.Vault(db)
  const a=await(await v.preview(raw)).confirm()
  let peak=0
  const measure=()=>{peak=Math.max(peak,[...db.rows].reduce((n,[k,val])=>n+Buffer.byteLength(k+val),0))}
  v.hook=measure
  const times={}
  async function time(name,fn){
    const start=performance.now(),result=await fn()
    times[name]=performance.now()-start
    return result
  }
  const out=await time('capture',()=>m.encode(w))
  assert.equal(out,raw)
  const receipt=await time('verified',()=>a.save(w))
  assert.equal(receipt.tick,w.tick)
  const restored=await time('restore',()=>new m.Vault(db).read(a.id))
  assert.equal(restored.raw,raw)
  return {...times,peak}
}
for(const kind of ['ordinary','strict','pulse']){
  const raw=kind==='pulse'?await candidate.encode(await fixture(candidate,'kindle',24)):
    await base.encode(advance(base,base.start(1,true,21,1000,kind==='strict'),125))
  for(let i=-1;i<7;i++){
    const versions=kind==='pulse'?[candidate]:i%2?[base,candidate]:[candidate,base]
    for(const m of versions){
      const measurement=await sample(m,raw)
      if(i>=0)console.log(JSON.stringify({kind,i,revision:m===base?'F06':'R1',sha:hash(raw),bytes:Buffer.byteLength(raw),...measurement}))
    }
  }
}
