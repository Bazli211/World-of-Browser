import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create} from './survey.mjs'
import {prepareFrontier} from '../../src/frontier.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import {ground} from '../../src/regions.ts'
import {stageRegion} from '../../src/generated.ts'
import {landscape} from '../../src/landscape.ts'
import {readFileSync} from 'node:fs'

test('The shipping solo and shared factories change only ordinary positions and versioned ranges',async()=>{
  for(const size of [128,256,1000])for(const shared of [false,true]){
    const w=create(21,size,'encounters',shared),r=w.regions[1],control=create(21,size,'legacy',shared)
    const original=control.regions[1].beasts
    assert.equal(JSON.stringify(r.beasts)===JSON.stringify(original),size===128)
    const raw=await encode(w),copy=await decode(raw)
    assert.equal(await encode(copy),raw)
    assert.equal(ground(copy.regions[1]).placement,undefined)
    const draft=stageRegion(w,r,landscape(21,size,size))
    while(!draft.slice()){}
    draft.commit()
    assert.equal(await encode(w),raw)
    original.forEach((b,i)=>Object.assign(b,{x:r.beasts[i].x,y:r.beasts[i].y}))
    if(size===256){
      assert.deepEqual(r.ranges,r.beasts.map(b=>b.y*size+b.x))
      control.regions[1].ranges=r.ranges
    }
    assert.equal(await encode(control),raw)
  }
  assert.throws(()=>prepareFrontier(1,256,'Rowan',0,0,false,'future'),/policy/)
})
test('Standalone and raw factories agree on the generated roster',()=>{
  const html=readFileSync('Standard.html','utf8')
  const {frontier}=Function(html.split('<script>')[1].split('modules["app"]=')[0]+'\nreturn modules')()
  const d=frontier.prepareFrontier(2,256,'Rowan',0,0)
  while(!d.stage.slice()){}
  assert.equal(JSON.stringify(d.finish()),JSON.stringify(create(2,256,'encounters')))
  assert(Buffer.byteLength(html)<=293477)
})
