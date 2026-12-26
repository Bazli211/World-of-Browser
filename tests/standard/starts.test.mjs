import {test} from 'node:test'
import assert from 'node:assert/strict'
import {prepareFrontier} from '../../src/frontier.ts'
import {ground,reachable,gates,open} from '../../src/regions.ts'
import {switchHero,player,MAX} from '../../src/engine.ts'
import {campbook} from '../../src/campbook.ts'
import {decode,encode} from '../../src/persistence/codec.ts'

function fresh(...a){
  const d=prepareFrontier(...a)
  while(!d.stage.slice()){}
  return d.finish()
}
test('G2 only offered sizes and seeds, cancel before publication',async()=>{
  for(const [seed,size] of [[3,129],[0,999],[-1,128],[2**32,256],[1.1,1000]])
    assert.throws(()=>fresh(seed,size,'Rowan',0,1))
  const b=campbook(()=>{})
  const stop=new AbortController()
  assert.equal(await b.create(1,1000,'Rowan',0,1,()=>stop.abort(),stop.signal),undefined)
})
test('G2 owned roster stays bounded, including the roaming traveller',async()=>{
  const w=fresh(0,128,'aRdeN',1,3)
  assert.equal(w.heroes[3].name,'Kara')
  for(let n=2;n<MAX;n++)assert.ok(switchHero(w,{name:'Ranger '+n,race:n%2,affinity:n%4},'auto'))
  assert.equal(w.heroes.filter(h=>h.owned).length,MAX)
  assert.equal(switchHero(w,{name:'Ninth',race:0,affinity:2},'auto'),false)
  assert.equal((await decode(await encode(w))).heroes.length,MAX+2)
})
for(const size of [128,256,1000])test('G2 fresh connected routes on 24 seeds · '+size,()=>{
  for(const seed of [...Array(22).keys(),83,4294967295]){
    const race=seed%2,element=(seed>>>1)%4
    const name=['Liora','Vex','Arden','Kara','Mira','Rowan'][seed%6]
    const w=fresh(seed,size,name,race,element),h=player(w),[home,r]=w.regions
    assert.equal(new Set(w.heroes.map(h=>h.name.toLowerCase())).size,w.heroes.length)
    assert.deepEqual([h.name,h.level,h.race,h.affinity,h.points],[name,1,race,element,0])
    const {sites}=ground(r)
    const gate=gates(w.regions,r.id).find(g=>g.to===home.id)
    assert.ok(gate&&open(r,gate)&&gates(w.regions,home.id).some(g=>g.to===r.id))
    const spire=sites.find(s=>s.id==='wob.frontier:spire')
    assert.ok(spire.x>Math.max(...sites.filter(s=>s.kind==='pass').map(s=>s.x)))
    assert.equal(sites.filter(s=>s.kind==='camp').length,2)
    for(const s of sites)assert.ok(open(r,s)&&reachable(r,s,gate)&&reachable(r,gate,s),s.id)
    console.log('G2_START',JSON.stringify({size,seed,race,element,connected:sites.length,goal:[spire.x,spire.y]}))
  }
})
