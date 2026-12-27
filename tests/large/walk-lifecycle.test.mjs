import {trial as crown} from '../../src/engine.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {client} from './client.mjs'
import {pair,neutral,target,walk} from '../hosted/fixture.mjs'
import {Room,manifest} from '../../host/large/room.mjs'
import {encode,decode} from '../../src/persistence/codec.ts'

test('50, 100, 250 ms and uneven renewal observe exactly the same 25 world ticks',()=>{
  for(const pattern of [[50],[100],[250],[25,135,380,10,20,240]]){
    const {room,cs:[c],w}=pair()
    let n=0,at=0
    for(let t=0;t<=3000;t+=100){
      while(at<=t){
        const packet=c.poll(at,walk(++n))
        assert.equal(packet.view.nav?.tick,w.tick>=25?25:undefined)
        at+=pattern[n%pattern.length]
      }
      assert(room.step(t))
      assert.equal(room.seats[0].nav?.tick,w.tick>=25?25:undefined)
    }
    console.log('G25_TIMING',pattern,n,w.tick)
  }
})

test('Before and after a stop, replacement and restarted controllers start neutral',async()=>{
  for(const ticks of [24,25]){
    const {room,cs:[c],run,w}=pair(),[s]=room.seats
    for(let i=0;i<ticks;i++)run()
    const old=await encode(w),t=100*ticks
    const conflict=room.exchange(s,{protocol:room.protocol,manifest,join:''},t)
    assert(conflict.conflict)
    const takeover=client(room,0,t,conflict.offer)
    assert.equal(takeover.poll(t).view.nav,null)
    assert(!s.walk&&!s.held&&!s.walkNo)
    assert.throws(()=>c.send(t,walk(26)),{status:403})
    assert.equal(await encode(w),old)
    const resumed=new Room(await decode(old),room.id,true),rejoin=client(resumed,0)
    assert.equal(rejoin.poll(0).view.nav,null)
    assert(!resumed.seats[0].held)
    assert.throws(()=>resumed.exchange(resumed.seats[0],takeover.request(),t),{status:403})
    assert.throws(()=>resumed.exchange(resumed.seats[0],{manifest,protocol:'wob-coop-4',join:''},t),/Reload or update/)
  }
})

test('Interrupt one seat while its partner walks and enters a trial',()=>{
  for(const i of [0,1]){
    const {room,cs,heroes,run}=pair(),j=1-i,partner=heroes[j]
    partner.level=3
    const rival=room.w.heroes[1+partner.faction]
    rival.level=3
    assert(crown(room.w,rival))
    const moving=n=>({input:{n,ctx:1,a:{...neutral,dx:-1}}})
    for(let n=1;n<=24;n++){
      const other=n===1?moving:()=>({})
      run(i?other:walk,i?walk:other)
    }
    assert(partner.x<target(j).x-1)
    const {rev,view}=cs[j].state
    cs[j].poll(2500,{order:{seq:1,rev,ctx:view.ctx,cmd:'trial'}})
    cs[i].poll(2500,walk(25,i))
    assert(room.step(2500))
    assert.equal(cs[i].poll(2501).view.nav.reason,'occupied')
    const trial=cs[j].poll(2501)
    assert(trial.view.area.arena&&!trial.view.nav&&trial.ack===1)
    assert.equal(trial.outcome.status,'applied')
    assert(!room.seats[j].held)
    assert(room.step(2600))
    assert.equal(cs[j].poll(2600).view.age,trial.view.age+1)
  }
})

test('Input races on ticks 24–26. Orders and their acknowledgments stay independent',()=>{
  for(const t of [24,25,26])for(const mode of ['click','same','key','attack','gate','burst']){
    const {room,cs:[c],run,heroes:[h],w}=pair(),[s]=room.seats
    for(let n=1;n<t;n++)run()
    const a={...neutral,dx:mode==='key'?-1:0,attack:mode==='attack'}
    const order={seq:1,ctx:1,rev:c.state.rev,cmd:'burst'}
    const request=mode==='click'?walk(t,0,2,{x:13,y:8}):mode==='same'?walk(t,0,2):
      mode==='burst'?{...walk(t),order}:{input:{n:t,ctx:1,a:mode==='gate'?{travel:w.regions[0].id}:a}}
    c.poll(t*100,request)
    assert(room.step(t*100))
    const next=c.poll(t*100+1,mode==='burst'?{order}:walk(t+1))
    assert.equal(next.ack,mode==='burst'?1:0)
    if(mode==='click'||mode==='key')assert.equal(h.x,13)
    if(mode==='attack')assert(h.cooldown>w.tick&&!s.nav)
    if(mode==='gate')assert(h.regionId===w.regions[0].id&&!s.nav&&!s.walk&&!s.held)
    if(mode==='same')assert(s.walk.id===2&&!s.nav&&!s.walk.idle)
    if(mode==='burst')assert(h.burst===w.tick+60&&s.history.length===1&&!s.head)
    assert.equal(h.kills,0)
  }
})
