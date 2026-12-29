import assert from 'node:assert/strict'
import {engine,fixture,advance,spells,hash} from './stage.mjs'
const m=await engine(),old=await engine(process.argv[2]||'.f06')
const stripped=w=>JSON.stringify(w,(key,value)=>key==='latePulse'?undefined:value)
for(const spell of spells){
  const before=await old.encode(await fixture(old,spell,23,'adjacent'))
  const files={23:before}
  for(const t of [24,25,26,27]){
    const w=advance(m,await m.decode(before),t),ref=advance(old,await old.decode(before),t)
    const out=files[t]=await m.encode(w)
    assert.equal(stripped(w),JSON.stringify(ref))
    if(t<27)await assert.rejects(old.decode(out),{name:'NotSupportedError'})
    else assert.equal(out,await old.encode(ref))
    const db=new m.MemoryStore(),v=new m.Vault(db)
    const a=await(await v.preview(before)).confirm()
    await a.save(w)
    const fresh=await new m.Vault(db).read(a.id)
    assert.equal(fresh.raw,out)
    // Match the two codecs above. Compare future choices against an independently
    // advanced world under the same policy. The frozen workflow also runs the original cross-policy comparison.
    const control=await m.decode(before)
    advance(m,control,t)
    assert.equal(await m.encode(control),out)
    for(let i=0;i<300;i++){
      assert.deepEqual(m.tick(fresh.world),m.tick(control))
      assert.equal(JSON.stringify(fresh.world),JSON.stringify(control))
    }
    const final=await m.encode(fresh.world)
    assert.equal(final,await m.encode(control))
    assert.equal(await old.encode(await old.decode(final)),final)
    console.log(JSON.stringify({spell,t,steps:300,sha:hash(out),final:hash(final)}))
  }
  for(const cuts of [[24],[23,24],[23,23,24],[24,26],[24,27],[24,25,27]]){
    const db=new m.MemoryStore(),v=new m.Vault(db),legacy=new old.Vault(db)
    const a=await(await v.preview(files[cuts[0]])).confirm()
    for(const t of cuts.slice(1))await a.save(await m.decode(files[t]))
    for(const damage of [false,true]){
      const copy=structuredClone(db.rows)
      if(damage){
        const healthy=[...db.rows].filter(([k])=>k.includes('/root/')).find(([,v])=>!JSON.parse(v).manifest.schemas.latePulse)
        if(!healthy)continue
        db.rows.set(healthy[0],'damaged')
      }
      const guard=structuredClone(db.rows)
      for(const action of ['read','takeover','read']){
        await assert.rejects(legacy[action](a.id),{name:'NotSupportedError'})
        assert.deepEqual(db.rows,guard)
      }
      const expected=damage?cuts.filter(t=>t>23&&t<27).at(-1):cuts.at(-1)
      assert.equal((await v.read(a.id)).raw,files[expected])
      db.rows=copy
    }
    const writer=await v.takeover(a.id)
    await writer.save(await m.decode(files[27]))
    assert.equal((await v.read(a.id)).raw,files[27])
  }
  for(const lib of [old,m]){
    const r=await fixture(lib,spell)
    const b=r.regions[0].beasts
    Object.assign(b[1],{x:25,y:11})
    Object.assign(b.find(x=>x.boss),{x:r.regions[0].residue[0].x,y:10,hp:4})
    const body=await lib.encode(r)
    const u=await m.decode(body),control=await m.decode(body)
    assert.equal(await m.encode(u),body)
    for(let i=0;i<24;i++){
      assert.deepEqual(m.tick(u),m.tick(control))
      assert.equal(JSON.stringify(u),JSON.stringify(control))
      if(u.tick===24){
        lib.tick(r)
        assert.equal(stripped(u),stripped(r))
        const copy=await m.decode(await m.encode(u))
        assert.equal(copy.regions[0].beasts.find(x=>x.boss).spawn,618)
      }
    }
  }
}
