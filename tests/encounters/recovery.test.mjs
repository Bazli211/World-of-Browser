import {legacy as asOld,historical} from '../forge/compare.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {create} from './survey.mjs'
import {tick,player} from '../../src/engine.ts'
import {signpost} from '../../src/frontier.ts'
import {ground,dist} from '../../src/regions.ts'
import {closeCrossings} from '../../src/generated.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import {fixture,cross} from '../standard/handoff.mjs'
import {openVault} from '../../host/large/vault.mjs'

const sha=s=>createHash('sha256').update(s).digest('hex')
function step(w){
  const h=player(w),r=w.regions[1],goal=ground(r).sites.find(s=>s.name==='Sun Spire')
  const effects=tick(w,h.regionId!==r.id?{travel:r.id}:{goal,attack:true})
  signpost(r,h)
  return effects
}
test('Six interruptions rejoin the same live trip, including creature lifetimes',async()=>{
  const w=create(1,256,'encounters'),r=w.regions[1],h=player(w)
  const snapshots=new Map(),copies=[],events=[]
  let kill,deadline
  for(let n=1;n<=900;n++){
    const fx=step(w)
    if(n===15)snapshots.set('approach',n)
    if(!snapshots.has('chase')&&r.beasts.some(b=>dist(h,b)<=6)&&h.regionId===r.id)snapshots.set('chase',n)
    if(!snapshots.has('bolt')&&r.bolts.some(b=>b.owner===h.id))snapshots.set('bolt',n)
    if(!kill&&h.kills){
      kill=n
      deadline=r.beasts.find(b=>b.spawn===r.clock+34).spawn
      snapshots.set('kill',n)
    }
    if(r.clock===deadline-1)snapshots.set('due',n)
    if(n===180){
      closeCrossings(w,r,['wob.frontier:bridge-0'])
      snapshots.set('closure',n)
    }
    for(const c of copies)if(n<=c.at+600){
      if((n+c.at)%31===0)ground(c.w.regions[1]).router.evict()
      assert.deepEqual(step(c.w),fx)
      if(n===180)closeCrossings(c.w,c.w.regions[1],['wob.frontier:bridge-0'])
      if(n===c.at+600){
        const expected=await encode(w)
        assert.equal(await encode(c.w),expected)
        events.push({label:c.label,at:c.at,end:n,hash:sha(expected)})
      }
    }
    for(const [label,at] of snapshots)if(n===at){
      const raw=await encode(w),copy=await decode(raw)
      assert.equal(await encode(copy),raw)
      copies.push({label,at,w:copy})
      if(process.env.G2_EXPORTS&&label==='bolt')writeFileSync(process.env.G2_EXPORTS+'/Basin-shot.wob.json',raw)
    }
  }
  assert.equal(events.length,6)
  console.log('G2_RECOVERY',JSON.stringify(events))
})

test('Observe a fresh autonomous departure before reserving Arden, then cross, autosave and restart',async t=>{
  for(const size of [128,256,1000]){
    const w=create(1,size,'encounters'),h=w.heroes[3]
    while(!h.trip&&w.tick<10000)tick(w)
    assert.equal(h.trip?.region,w.regions[1].id)
    const raw=await encode(w),{dir,options}=await fixture(t,raw)
    let v=await openVault(dir,options)
    try{
      assert(!v.room.w.heroes[3].trip)
      const report=await cross(v,{stay:false})
      const after=await encode(v.room.w)
      await v.close(false)
      v=await openVault(dir,{standard:true})
      assert.equal(await encode(v.room.w),after)
      console.log('G2_HANDOFF',{size,at:w.tick,...report})
    }finally{await v.close(false)}
  }
})
test('Real RC1 reader accepts old copies and refuses new default rules before play',{skip:!process.env.WOB_RC1},async()=>{
  const {pathToFileURL}=await import('node:url'),{resolve}=await import('node:path')
  const load=file=>import(pathToFileURL(resolve(process.env.WOB_RC1,file)))
  const old=await load('src/persistence/codec.ts')
  const {prepareFrontier}=await load('src/frontier.ts')
  const d=prepareFrontier(1,256,'Rowan',0,0)
  while(!d.stage.slice()){}
  const prior=await old.encode(d.finish()),fresh=await encode(create(1,256,'encounters'))
  assert.equal(historical(await encode(await decode(prior))),prior)
  assert.equal(await old.encode(await old.decode(prior)),prior)
  await assert.rejects(old.decode(fresh),{name:'NotSupportedError'})
  if(process.env.G2_EXPORTS){
    writeFileSync(process.env.G2_EXPORTS+'/RC1.wob.json',prior)
    writeFileSync(process.env.G2_EXPORTS+'/Basin-new.wob.json',fresh)
  }
})
