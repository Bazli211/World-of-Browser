import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ground} from '../../src/regions.ts'
import {closeCrossings} from '../../src/generated.ts'
import {trailIssue} from '../../src/trails.ts'
import {walk,target,pair,neutral} from '../hosted/fixture.mjs'

test('Each seat stalls on repeat 24, not poll 24. Late renewals stay retired',()=>{
  const {cs,run,room,w,r,heroes}=pair()
  const [a,b]=room.seats
  for(let i=0;i<24;i++)run()
  assert.equal(a.walk.idle,23)
  for(let i=0;i<50;i++)cs[0].poll(2401,walk(24))
  assert.equal(a.walk.idle,23)
  room.pause='Storage'
  assert(!room.step(2410))
  assert(!a.nav)
  room.pause=''
  run()
  for(const [i,s] of room.seats.entries()){
    assert.deepEqual(s.nav,{id:1,ctx:1,status:'stopped',reason:'occupied',tick:25})
    assert(!s.held&&!s.walk&&!s.ack)
    assert.deepEqual(cs[i].poll(2501).view.nav,s.nav)
    r.beasts[i].y++
  }
  run()
  assert(!a.held&&!b.held)
  run(n=>walk(n,0,2))
  assert.equal(a.nav.status,'arrived')
  assert.equal(a.nav.tick,27)
  assert.equal(b.nav.tick,25)
  assert.equal(heroes[0].x,15)
  assert.equal(heroes[1].x,28)
  assert.equal(w.tick,27)
})

test('A repeated selection cannot mutate its target or cross the 600 ms expiry',()=>{
  const {room,cs,heroes}=pair(),c=cs[0],s=room.seats[0]
  for(const id of [undefined,0,-1,1.5,2**53,null]){
    const m=walk(1,0,id)
    if(id===undefined)delete m.input.walk
    assert.throws(()=>c.send(2,m),{status:400})
  }
  c.poll(5,walk(1))
  assert.throws(()=>c.send(15,walk(2,0,1,target(1))),{status:400})
  c.poll(605,walk(2))
  assert(room.step(605))
  assert.equal(c.poll(606).view.nav.reason,'expired')
  c.poll(607,walk(3,0,2,{x:13,y:8}))
  c.poll(608,walk(4))
  assert(room.step(609))
  assert.equal(heroes[0].x,13)
  assert.equal(s.nav.id,2)
  assert.equal(s.nav.status,'arrived')
})

test('A long detour evicts the oldest tile. Two-tile reversals stop at 24',()=>{
  const {r,heroes:[h]}=pair(),state={recent:[],idle:0}
  const watch=x=>trailIssue(state,r,{...h,x},target())
  for(let i=0;i<3;i++)for(let x=14;x<32;x++)assert.equal(watch(x),undefined)
  assert.equal(state.recent.length,16)
  for(let i=0;i<23;i++)assert.equal(watch(30+i%2),undefined)
  assert.equal(watch(31),'occupied')
})

test('Closed crossings, privacy boundary and an open but immobile target',()=>{
  const {w,room,r,cs,heroes}=pair(),idx=ground(r),[s,u]=room.seats
  closeCrossings(w,r,idx.crossings.filter(c=>c.kind==='bridge').map(c=>c.id))
  const bridge=idx.crossings.find(c=>c.kind==='bridge')
  const p={x:bridge.x,y:bridge.y}
  cs[0].poll(10,walk(1,0,1,p))
  cs[1].poll(10,walk(1,1))
  heroes[1].x=99
  assert(room.step(11))
  assert.equal(s.nav.reason,'closed')
  assert.equal(u.nav.reason,'outside')
  heroes[0].move=99
  r.beasts[0].y++
  for(let i=2;i<=26;i++){
    cs[0].poll(100*i,walk(i,0,2))
    assert(room.step(100*i))
  }
  assert.equal(s.nav.reason,'blocked')
})

test('Failed draft observation rolls back both seats and orders before stop or arrival',()=>{
  for(const arrive of [false,true]){
    const f=pair(),ref=pair()
    for(const p of [f,ref]){
      p.heroes.forEach(h=>h.move=25)
      for(let j=1;j<=25;j++){
        if(j===25&&arrive)p.r.beasts[0].y++
        p.cs.forEach((c,i)=>c.poll(j*100,{...walk(j,i),order:j===25&&i?{seq:1,ctx:1,cmd:'burst',rev:c.state.rev}:null}))
        if(p===f&&j>=24){
          const idx=ground(p.r),same=idx.same
          const snapshot=()=>JSON.stringify([p.w,p.room.seats,p.room.lastEffects])
          const before=snapshot()
          idx.same=(to,...rest)=>{
            if(to===p.room.seats[1].walk.goal)throw Error('Connectivity unavailable')
            return same(to,...rest)
          }
          assert.equal(p.room.step(j*100),false)
          idx.same=same
          assert.equal(snapshot(),before)
        }
        assert(p.room.step(j*100))
      }
    }
    assert.equal(JSON.stringify(f.w),JSON.stringify(ref.w))
    assert.deepEqual(f.room.lastEffects,ref.room.lastEffects)
    assert.equal(f.room.seats[0].nav.status,arrive?'arrived':'stopped')
    assert.equal(f.room.seats[1].ack,1)
    assert.equal(f.room.seats[1].nav.reason,'occupied')
  }
})

test('An early clearance allows arrival and a manual direction supersedes a blocked walk',()=>{
  const {run,r,room,heroes}=pair()
  for(let i=0;i<22;i++)run()
  r.beasts[0].y++
  run(walk,n=>({input:{n,ctx:1,a:{...neutral,dx:-1}}}))
  assert.equal(room.seats[0].nav.status,'arrived')
  assert(!room.seats[1].walk&&!room.seats[1].nav)
  assert.equal(heroes[1].x,27)
})
