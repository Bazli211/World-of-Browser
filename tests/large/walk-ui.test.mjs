import test from 'node:test'
import assert from 'node:assert/strict'
import {page} from './input-page.mjs'
import {apply,frame,assemble} from '../../host/large/wire.mjs'
import {split,partAt} from '../../host/large/stream.mjs'
import {road,pair,target,walk,neutral} from '../hosted/fixture.mjs'

function click(ui,{x,y}){
  const f=ui.read('frameView')
  ui.el('canvas').onpointerdown({clientX:700*(x-f.x+.5)/f.cols,clientY:420*(y-f.y+.5)/f.rows})
}
async function stalled(i){
  const f=road(),{room,r,w}=f,s=room.seats[i]
  const ui=page(room,i)
  r.beasts[i].y++
  await ui.start()
  click(ui,target(i))
  r.beasts[i].y--
  for(let j=0;j<25;j++){
    const {input}=await ui.poll()
    assert.deepEqual(input.a,{goal:target(i)})
    assert.equal(input.walk,1)
    assert(room.step(w.tick*100))
  }
  assert.equal(s.nav.reason,'occupied')
  assert.equal(s.held,null)
  return {...f,ui,s}
}

for(const i of [0,1])test('First stop view, independent ground retry and precise arrival on seat '+i,async()=>{
  const {ui,room,s,w,r}=await stalled(i)
  room.notice='Storage pending'
  await ui.poll()
  assert.equal(ui.el('walkStop').hidden,false)
  assert.match(ui.el('walkWhy').textContent,/creature/)
  assert.equal(ui.el('notice').textContent,room.notice)
  assert.equal(ui.el('status').textContent,'Connected')
  assert.deepEqual((await ui.poll()).input.a,neutral)
  ui.el('retry').onclick()
  const {input}=await ui.poll()
  assert.deepEqual(input.a,{goal:target(i)})
  assert.equal(input.walk,2)
  assert.equal(ui.el('walkStop').hidden,true)
  r.beasts[i].y++
  assert(room.step(w.tick*100))
  await ui.poll()
  assert.equal(s.nav.status,'arrived')
  assert.deepEqual((await ui.poll()).input.a,neutral)
  r.beasts[i].y--
  await ui.poll()
  click(ui,target(i))
  assert.equal((await ui.poll()).input.a.prey,i)
})

test('Dismissal, blur and a newer manual direction or target beat the previous notice',async()=>{
  for(const mode of ['dismiss','blur','key','click','disconnect']){
    const {ui,room,w}=await stalled(0)
    if(mode==='disconnect'){
      ui.drop()
      await ui.poll()
      await ui.poll()
      assert.equal(room.seats[0].gen,2)
    }
    if(mode==='dismiss'){
      await ui.poll()
      ui.el('dismiss').onclick()
    }
    if(mode==='blur')ui.env.window.onblur()
    if(mode==='key')ui.key('a')
    const goal={x:12,y:8}
    if(mode==='click')click(ui,goal)
    await ui.poll()
    const {input}=await ui.poll()
    assert.deepEqual(input.a,mode==='click'?{goal}:mode==='key'?{...neutral,dx:-1}:neutral)
    assert.notEqual(ui.el('walkStop').hidden,false)
    assert(room.step(w.tick*100))
  }
})

test('Lost stop, stale packet, explicit clear, split and malformed terminal fields',()=>{
  const {room,cs:[c],run}=pair(),s=room.seats[0]
  for(let j=0;j<25;j++)run()
  const lost=c.send(2501,walk(26))
  assert(lost.base&&lost.v.nav)
  const stop=c.poll(2502,walk(27))
  assert.equal(stop.view.nav.reason,'occupied')
  assert.equal(c.accept(lost),stop)
  const full=c.send(2503,{rev:0})
  const parts=split({...full,n:'x'.repeat(75000)},0),cache={}
  assert(parts.parts.length>1)
  let done
  for(let i=0;i<parts.parts.length;i++)done=assemble(cache,partAt({...s,parts},i),c.binding,i)
  assert.deepEqual(apply(null,done,c.binding).view.nav,s.nav)
  for(const edit of [{id:0},{ctx:2},{reason:'unknown'},{reason:null},{tick:99},{private:1},{status:'arrived'}]){
    const v={...full.v,nav:{...s.nav,...edit}}
    const m=frame({...s,base:null},v,25,null)
    assert.throws(()=>apply(null,m,c.binding),/Resynchronize/)
    const delta=frame({...s,base:{view:full.v,rev:full.r}},v,25,null)
    assert.throws(()=>apply(apply(null,full,c.binding),delta,c.binding),/Resynchronize/)
  }
  c.accept(full)
  const cleared=c.send(2504,walk(28,0,2))
  assert.equal(cleared.v.nav,null)
  assert.equal(c.accept(cleared).view.nav,null)
  assert.equal(c.accept(lost).view.nav,null)
})
