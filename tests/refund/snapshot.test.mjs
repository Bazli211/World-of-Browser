import assert from 'node:assert/strict'
import test from 'node:test'
import {engine,fixture,advance,spells} from './stage.mjs'
import {rewrite} from '../persistence/mutate.mjs'
import {lengthOf,digest} from '../../src/persistence/codec.ts'
const m=await engine()
for(const spell of spells){
  test(spell+' snapshots while crossing either edge of the three-tick window',async()=>{
    for(const t of [23,24,25,26,27]){
      const w=await fixture(m,spell,t),raw=await m.encode(w)
      const pending=m.encode(w)
      advance(m,w,t===23?24:Math.max(27,t+1))
      assert.equal(await pending,raw)
      const loaded=await m.decode(raw)
      assert.equal(loaded.tick,t)
      assert.equal(await m.encode(loaded),raw)
      assert.equal(JSON.parse(raw).manifest.schemas.latePulse,t>23&&t<27?1:undefined)
    }
  })
  test(spell+' queued publication, concurrent export, refusal and retry',async()=>{
    for(const fail of [true,false]){
      const db=new m.MemoryStore(),v=new m.Vault(db)
      const w=await fixture(m,spell),initial=await m.encode(w)
      const a=await(await v.preview(initial)).confirm()
      v.hook=step=>{if(fail&&step==='prepare:before')throw Error('offline')}
      const jobs=[]
      for(const t of [24,25,26]){
        m.tick(w)
        jobs.push([a.save(w),m.encode(w)])
      }
      m.tick(w)
      const results=await Promise.allSettled(jobs.map(j=>j[0]))
      for(const [i,j] of jobs.entries())assert.equal((await m.decode(await j[1])).tick,24+i)
      if(fail){
        assert(results.every(x=>x.status==='rejected'))
        assert.equal((await v.read(a.id)).raw,initial)
        v.hook=()=>{}
        assert.equal((await a.save(await m.decode(await jobs[2][1]))).tick,26)
      }else assert.deepEqual(results.map(r=>r.value.tick),[24,26,26])
      assert.equal((await new m.Vault(db).read(a.id)).raw,await jobs[2][1])
    }
  })
  test(spell+' rejects inconsistent evidence on capture and freshly hashed import',async()=>{
    const raw=await m.encode(await fixture(m,spell,24))
    const changes=[
      (s,c)=>delete c.latePulse,(s,c)=>c.latePulse=null,(s,c)=>c.latePulse=['1.1.0'],
      (s,c)=>c.latePulse='2.1.0',(s,c)=>c.latePulse='1.2.0',(s,c)=>c.latePulse='1.1.1',
      (s,c)=>c.latePulse='1.01.0',(s,c)=>c.latePulse='1.1.0 1.1.0',
      (s,c)=>c.zone='wob.frontier:basin',(s,c)=>c.id='wob.runes:kindle',(s,c)=>c.due++,
      (s,c)=>c.accepted++,(s,c)=>c.base++,(s,c)=>c.balance+=3,
      s=>s.id='wob.runes:breathcaller',s=>s.channel++,s=>s.channel--,s=>s.channel+=3,
      s=>s.form=0,s=>s.form+=3,s=>s.ground++,s=>s.seq++,
      (s,c,a)=>a.end++,(s,c,a)=>a.end--,(s,c,a)=>a.end=18,(s,c,a)=>a.owner=3,
      (s,c,a)=>a.seq++,(s,c,a)=>a.credit=true,(s,c,a)=>a.refund=true,
      (s,c,a)=>a.pulse=19,(s,c,a)=>a.id=c.latePulse='1.1.1',
      (s,c,a,r)=>r.residue=[],
      (s,c,a,r)=>r.residue.push({...a,x:a.x+1,id:'1.1.1'}),
      (s,c,a,r,h)=>{delete h.build.ranks['wob.runes:banked-ember'];h.points++;h.build.slots[3]='';c.refund=false}
    ]
    for(const change of changes){
      const alter=w=>{
        const h=w.heroes[0],r=w.regions[0]
        change(h.soul,h.soul.pending,r.residue[0],r,h)
      }
      const live=await m.decode(raw)
      alter(live)
      await assert.rejects(m.encode(live),String(change))
      const forged=await rewrite(raw,alter)
      await assert.rejects(m.decode(forged),String(change))
    }
    for(const x of [null,false,true,0,'1',2,{},[]]){
      const changed=await rewrite(raw,(...a)=>a.at(-1).schemas.latePulse=x)
      await assert.rejects(m.decode(changed),{name:'NotSupportedError'})
    }
    await assert.rejects(m.decode(await rewrite(raw,(...a)=>delete a.at(-1).schemas.latePulse)),/marker/)
    const control=await m.encode(await fixture(m,spell,27))
    await assert.rejects(m.decode(await rewrite(control,(...a)=>a.at(-1).schemas.latePulse=1)),/marker/)
    const d=JSON.parse(raw)
    d.bodies[0]=d.bodies[0].replace('"latePulse":','"latePulse":"1.1.0","latePulse":')
    Object.assign(d.manifest.files[0],{bytes:lengthOf(d.bodies[0]),hash:await digest(d.bodies[0])})
    d.checksum=await digest(JSON.stringify(d.manifest))
    await assert.rejects(m.decode(JSON.stringify(d)),/duplicated/)
    await assert.rejects(m.decode(raw.replace('"latePulse":1','"latePulse":1,"latePulse":1')),/duplicated/)
  })
}
