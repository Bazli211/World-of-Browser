import assert from 'node:assert/strict'
import {engine,hash} from '../refund/stage.mjs'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import {writeFileSync} from 'node:fs'
const m=await engine()
export async function story(race){
  const w=m.start(race,false,2201,256),h=w.heroes[0],id=h.soul.id
  assert(m.switchHero(w,{name:'Sky',race:1-race,affinity:0},'auto'))
  const cuts=new Map(),payments=[]
  let firstMove=0,arrival=0,departure=0
  for(let t=1;t<=12000;t++){
    const r=m.region(w,h),inside=m.atCamp(r,h),x=h.x,y=h.y,rank=h.reinforcement
    const before=h.ore
    m.tick(w)
    const here=r===m.region(w,h),inRange=m.atCamp(m.region(w,h),h)
    if(h.soul.pending&&!cuts.has('cast'))cuts.set('cast',t)
    if(here&&!inside&&inRange&&!rank)arrival=t
    if(here&&rank===0&&r===w.regions[2]&&before>=3&&!firstMove&&(h.x!==x||h.y!==y))firstMove=t
    if(h.reinforcement!==rank){
      assert.equal(h.reinforcement,rank+1)
      assert.equal(h.ore,before-3)
      assert(inside&&h.falls===0)
      assert(h.memories.some(s=>s.includes('Spent 3 ore at camp. Reinforcement '+(rank+1)+'/3.')))
      if(!rank){
        assert(firstMove&&arrival>firstMove)
        cuts.set('before walk',firstMove-1)
        cuts.set('walk',Math.floor((firstMove+arrival)/2))
        cuts.set('arrival',arrival)
      }
      cuts.set('before '+(rank+1),t-1)
      cuts.set('paid '+(rank+1),t)
      payments.push({tick:t,region:r.id,clock:r.clock,x,y,before,after:h.ore,rank:h.reinforcement})
    }
    if(rank===3&&!inRange){departure=t;cuts.set('away',t);break}
  }
  assert.equal(payments.length,3)
  assert(departure&&cuts.has('cast'))
  const u=m.start(race,false,2201,256)
  assert(m.switchHero(u,{name:'Sky',race:1-race,affinity:0},'auto'))
  const frames=new Map(),fx=[],states=[]
  for(let t=1;t<=departure+40;t++){
    const effects=m.tick(u)
    if(t>=departure)states[t]=hash(JSON.stringify(u))
    fx[t]=effects
    if([...cuts.values()].includes(t))frames.set(t,await m.encode(u))
    if(t===departure)assert.equal(await m.encode(u),await m.encode(w))
  }
  const reclaimed=await m.decode(frames.get(departure))
  assert(m.switchHero(reclaimed,{id:1},'auto'))
  assert.equal(m.player(reclaimed).soul.id,id)
  assert.deepEqual(m.player(reclaimed).soul,h.soul)
  assert.equal(m.player(reclaimed).ore,h.ore)
  assert.equal(m.player(reclaimed).reinforcement,3)
  assert.deepEqual(m.player(reclaimed).memories,h.memories)
  return {race,firstMove,arrival,departure,payments,cuts,frames,fx,states,end:await m.encode(u),reclaimed:await m.encode(reclaimed)}
}
if(import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const old=await engine(process.argv[2]||'.accepted')
  for(const race of [0,1]){
    const {payments,firstMove,arrival,departure,cuts,frames,fx,states,end,reclaimed}=await story(race)
    const name=race?'Demon':'Human'
    const results=[]
    for(const [t,raw] of frames){
      const db=new m.MemoryStore(),vault=new m.Vault(db)
      const a=await(await vault.preview(raw)).confirm()
      const copy=(await new m.Vault(db).read(a.id)).world
      assert.equal(await old.encode(await old.decode(raw)),raw)
      while(copy.tick<departure+40){
        const effects=m.tick(copy)
        assert.deepEqual(effects,fx[copy.tick])
        if(states[copy.tick])assert.equal(hash(JSON.stringify(copy)),states[copy.tick])
      }
      assert.equal(await m.encode(copy),end)
      results.push([t,hash(raw)])
    }
    if(process.env.STORIES){
      for(const key of ['walk','paid 1','away','reclaimed']){
        const raw=key==='reclaimed'?reclaimed:frames.get(cuts.get(key))
        writeFileSync(join(process.env.STORIES,name+'-'+key.replace(' ','-')+'.wob.json'),raw)
      }
    }
    console.log(JSON.stringify({name,firstMove,arrival,payments,departure,cuts:Object.fromEntries(cuts),results,final:hash(end),reclaimed:hash(reclaimed)}))
  }
}
