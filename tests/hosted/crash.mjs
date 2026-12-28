import {legacy as asOld,historical} from '../forge/compare.mjs'
// Linux / Node 24. Run from G.1 source, with WOB_G0 pointing to a separate dcab72c source.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtemp,readFile,writeFile,rm,cp} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
const mod=p=>import(pathToFileURL(resolve(p)))
const {openVault}=await mod('host/large/vault.mjs')
if(process.argv[2]==='child'){
  const [, , ,dir,stage]=process.argv
  await openVault(dir,{standard:true,hook:point=>{
    if(point===stage)process.kill(process.pid,'SIGKILL')
  }})
  throw Error('Missed requested interruption')
}
const old=await mod(join(process.env.WOB_G0,'host/large/vault.mjs'))
const {prepareFrontier}=await mod('src/frontier.ts')
const {tick}=await mod('src/engine.ts')
const {encode,decode}=await mod('src/persistence/codec.ts')
const {client}=await mod('tests/large/client.mjs')
const stages=['captured','written','flushed','verified','published','confirmed']
const sha=x=>createHash('sha256').update(x).digest('hex')
const file=(dir,n)=>join(dir,'generation-'+(n%2)+'.json')
const root=await mkdtemp(join(tmpdir(),'wob-g1-crash-'))
try{
  const builder=prepareFrontier(1,256,'Rowan',0,0,false,'legacy')
  while(!builder.stage.slice()){}
  const w=builder.finish()
  for(const at of [282,1509]){
    while(w.tick<at)tick(w)
    const phase=w.heroes[3].trip.phase
    const original=historical(await encode(w))
    if(at===282)assert.equal(sha(original),'87281b6d7e85355e4fe040babd45a866145d060b8a751b0ae2e6925088e58148')
    const restore=join(root,at+'.solo')
    await writeFile(restore,original)
    const options={restore,standard:true,approve:async()=>true}
    const clean=await openVault(join(root,'clean'+at),options)
    const expected=await encode(clean.room.w)
    assert.equal(clean.room.w.heroes[3].trip,undefined)
    await clean.close(false)
    for(const generation of [1,2]){
      const template=join(root,'old'+at+'-'+generation)
      const before=await old.openVault(template,options)
      assert.equal(before.room.w.heroes[3].trip.phase,phase)
      const roomId=before.room.id
      assert(await before.close(generation===2))
      const previous=await readFile(file(template,generation),'utf8')
      assert(JSON.parse(previous).body===original)
      // When using two slots destroy only the older, non-winning generation.
      if(generation===2)await writeFile(file(template,1),'truncated')
      for(const stage of stages){
        const dir=join(root,'copy'+at+'-'+generation+'-'+stage)
        await cp(template,dir,{recursive:true})
        const child=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'child',dir,stage],{timeout:60000,encoding:'utf8'})
        assert.equal(child.signal,'SIGKILL',child.stderr)
        assert(!child.error)
        assert(previous===await readFile(file(dir,generation),'utf8'))
        let publications=0
        const opts={standard:true,hook:s=>{if(s==='confirmed')publications++}}
        let v=await openVault(dir,opts)
        assert.equal(publications,stages.indexOf(stage)<4?1:0)
        assert.equal(v.room.id,roomId)
        assert.equal(v.room.durable,at)
        assert.equal(sha(await encode(v.room.w)),sha(expected))
        const fixed=JSON.parse(await readFile(file(dir,generation+1),'utf8'))
        assert.equal(fixed.meta.generation,generation+1)
        assert(fixed.body===expected)
        await assert.rejects(openVault(dir,{standard:true}),/busy|lock unavailable/)
        await v.close(false)
        const initialCount=publications
        v=await openVault(dir,opts)
        assert.equal(publications,initialCount)
        const {room}=v,host=client(room,0)
        let guest=client(room,1)
        host.poll(0);guest.poll(0)
        const target=room.w.regions[0].id
        assert(guest.state.view.gates.some(g=>g.to===target))
        const deadline=at+50-at%50
        let arrived=null,joins=0
        for(let n=1;room.w.tick<deadline;n++){
          const now=n*100
          if(n===2||n===10||n===15){
            guest=client(room,1,now,guest.control)
            guest.poll(now);joins++
          }
          host.poll(now)
          const a=arrived?{dx:0,dy:0,attack:false}:{travel:target}
          guest.poll(now,{input:{n,ctx:guest.state.view.ctx,a}})
          assert(v.step(now));guest.poll(now)
          if(room.w.heroes[3].regionId===target)arrived??=room.w.tick
        }
        assert.equal(arrived,at===282?286:1515)
        for(let i=0;i<2000&&!room.pause&&room.durable!==deadline;i++)await new Promise(r=>setTimeout(r,5))
        assert(!room.pause);assert.equal(room.durable,deadline)
        const raw=await encode(room.w)
        const path=join(dir,'portable')
        await v.exportTo(path)
        assert(raw===await readFile(path,'utf8'))
        await v.close(false)
        v=await openVault(dir,{standard:true})
        assert.equal(v.room.id,roomId)
        assert.equal(v.room.durable,deadline)
        assert(raw===await encode(v.room.w))
        assert.equal(v.room.w.heroes[3].regionId,target)
        await v.close(false)
        assert(original===await readFile(restore,'utf8'))
        const solo=await decode(raw)
        tick(solo)
        assert.equal((await decode(await encode(solo))).tick,deadline+1)
        console.log(JSON.stringify({phase,at,generation,damagedOlderSlot:generation===2,stage,signal:child.signal,repairWritesOnRecovery:initialCount,reconnects:joins,arrived,restored:deadline,solo:solo.tick,finalHash:sha(raw)}))
      }
    }
  }
}finally{await rm(root,{recursive:true,force:true})}
