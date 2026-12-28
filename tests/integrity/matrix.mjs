// The frozen control must reproduce the losses. Current code must reject every ambiguity.
import assert from 'node:assert/strict'
import {from,packet,store,paid,scenarios,prior} from './examples.mjs'
import {sha} from '../forge/control.mjs'
const control=process.argv[2]==='--control'
const root=control?(process.env.WOB_F051||'.f051'):'.'
const {harness}=await from(root,'tests/ui-harness.mjs')
const {load,slots,paidSlots}=await from(root,'src/storage.ts')
let pass=0,count=0
for(const [keys,path] of [[paidSlots,prior],[slots,root]]){
  const world=await paid(path),schema=JSON.parse(world).v
  const good=packet(8,world)
  for(const side of [0,1])for(const [name,valid,raw] of scenarios(world)){
    const memory=new Map([[keys[side],good],[keys[1-side],raw]])
    const before=new Map(memory),db=store(memory)
    const first=load(db),ui=harness(memory)
    const warning=ui.el('panel').innerHTML.includes('unreadable')
    assert.deepEqual(before,memory)
    assert.equal(warning,first.recovered)
    ui.click('resume')
    const fresh=harness(memory),read=load(db),h=read.w.heroes[0]
    assert(fresh.el('panel').innerHTML.includes('resume'))
    const retained=memory.get(keys[side])===good
    const matches=first.rev===(valid?9:8)&&warning===!valid&&h.reinforcement===3&&h.ore===5&&
      (schema===3?retained&&memory.get(keys[1-side])===raw:valid||retained)
    assert.equal(matches,!control||valid||name==='invalid',name)
    if(control&&name==='down'&&schema===4){
      assert.deepEqual([first.rev,warning,read.rev,h.reinforcement,retained],[9,false,10,0,false])
      assert.deepEqual(slots.map(k=>JSON.parse(JSON.parse(memory.get(k)).world).heroes[0].reinforcement),[0,0])
    }
    count++
    if(matches)pass++
    console.log('SLOT',JSON.stringify({schema,side,name,rev:first.rev,warning,rank:h.reinforcement,ore:h.ore,
      retained,bytes:retained?Buffer.byteLength(good):0,sha:sha(good),matches}))
  }
}
assert.deepEqual([pass,count],[control?16:48,48])
console.log('MATRIX',control?'accepted failure control':'current',pass,count)
