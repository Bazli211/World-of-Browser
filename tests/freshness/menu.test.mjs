import {test} from 'node:test'
import assert from 'node:assert/strict'
import {harness} from '../ui-harness.mjs'
import {paid,packet,store} from '../integrity/examples.mjs'
import {inspect,slots,decode} from '../../src/storage.ts'

const w=decode(await paid('.',2))
w.heroes[0].ore=8
const current=JSON.stringify(w)
const key='wob.classic'
const money=w=>[w.tick,w.heroes[0].reinforcement,w.heroes[0].ore]
const open=(ui,button)=>button?ui.click('menu'):ui.key('Escape')

test('Pause renders this attempt, preserves conflicts and rotates only once',async()=>{
  let checks=0,pending=0,single=0
  for(const width of [390,1280])for(const side of [0,1]){
    for(const mode of ['healthy','conflict','full','read','denied','delayed','delayed-conflict','delayed-full']){
      const asyncSave=mode==='denied'||mode.startsWith('delayed')
      const healthy=mode==='healthy'||mode==='delayed',conflict=mode.endsWith('conflict')
      const m=new Map([[slots[side],packet(7,current)]]),db=store(m),queue=[]
      const locks={request(name,options,fn){
        assert.equal(name,key);assert(options.ifAvailable)
        queue.push(fn);return Promise.resolve()
      }}
      const a=harness(m,width,undefined,undefined,asyncSave?locks:undefined)
      const modal=a.el('modal'),hud=a.el('saved'),get=a.document.getElementById
      // Model element replacement. Updating the old receipt must not fix new markup.
      let markup='',receipt
      Object.defineProperty(modal,'innerHTML',{get:()=>markup,set(s){
        markup=s
        const match=s.match(/id="receipt" role="status">([^<]*)</)
        receipt=match?{textContent:match[1]}:null
      }})
      a.document.getElementById=id=>id==='receipt'?receipt:get(id)
      a.click('resume')
      if(asyncSave)queue.shift()({})
      assert.equal(hud.textContent,'Saved locally')
      a.advance(17)
      if(conflict){
        const b=harness(m,width)
        b.click('resume');b.key('j');b.click('do-forge:2')
        b.events['window:blur']();b.events['window:pagehide']()
        for(const k of slots)assert.deepEqual(money(decode(JSON.parse(m.get(k)).world)),[0,3,5])
      }
      const before=new Map(m),rev=inspect(db).head.rev
      let writes=0
      const read=m.get.bind(m),write=m.set.bind(m)
      m.set=(k,v)=>{
        if(slots.includes(k)){
          writes++
          if(mode.endsWith('full'))throw new DOMException('Full','QuotaExceededError')
        }
        return write(k,v)
      }
      if(mode==='read')m.get=k=>{if(k===slots[0])throw Error('Unavailable');return read(k)}
      open(a,side)
      assert(modal.open)
      if(asyncSave){
        assert.equal(queue.length,1)
        assert.equal(receipt.textContent,'Saving…')
        assert.equal(receipt.textContent,hud.textContent)
        assert.equal(writes,0)
        queue.shift()(mode==='denied'?null:{})
        pending++
      }
      m.get=read
      assert.match(markup,/data-act="export"/)
      if(conflict){
        assert.match(markup,/Local saving stopped/)
        assert.equal(receipt,null)
        assert.equal(hud.textContent,'Unsaved · Save changed')
        a.click('close');open(a,!side)
        assert.equal(receipt.textContent,'Unsaved · Export only')
        a.click('review');a.click('local')
        assert.deepEqual(money(decode(await a.downloads.at(-1).text())),[0,3,5])
      }else{
        assert.equal(receipt.textContent,healthy?'Saved locally':'Unsaved · Export')
        assert.equal(hud.textContent,receipt.textContent)
      }
      a.click('export')
      assert.deepEqual(money(decode(await a.downloads.at(-1).text())),[17,2,8])
      assert.equal(queue.length,0)
      assert.equal(writes,Number(healthy||mode.endsWith('full')))
      if(healthy){
        assert.equal(inspect(db).head.rev,rev+1)
        assert.deepEqual(money(inspect(db).head.w),[17,2,8])
        single++
      }else assert.deepEqual(new Map(m),before)
      checks++
    }
  }
  assert.deepEqual([checks,pending,single],[32,16,8])
})

test('Opening Pause during a pending blur shares its single request',()=>{
  const q=[],m=new Map([[slots[0],packet(1,current)]])
  const a=harness(m,390,undefined,undefined,{request(k,o,fn){q.push(fn);return Promise.resolve()}})
  a.click('resume');q.shift()({})
  a.advance(17);a.events['window:blur']();a.click('menu')
  assert.equal(q.length,1)
  assert.match(a.el('modal').innerHTML,/id="receipt" role="status">Saving…</)
  q.shift()({})
  assert.equal(inspect(store(m)).head.rev,3)
})

test('Hosted Pause leaves offline slots, lock requests and receipts alone',()=>{
  const m=new Map([[slots[1],packet(7,current)]]),before=new Map(m)
  let requests=0
  const a=harness(m,390,{input(){},start(receive){receive(current)}},undefined,{request(){requests++}})
  for(const button of [true,false]){
    open(a,button)
    assert.match(a.el('modal').innerHTML,/The host manages saves/)
    assert.doesNotMatch(a.el('modal').innerHTML,/receipt|data-act="export"/)
    a.click('close')
  }
  assert.equal(requests,0)
  assert.deepEqual(m,before)
})
