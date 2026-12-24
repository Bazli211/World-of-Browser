import test from 'node:test'
import assert from 'node:assert/strict'
import {fixedLanding,ground,landing,open} from '../../src/regions.ts'
import {closeCrossings} from '../../src/generated.ts'
import {landscape} from '../../src/landscape.ts'
import {basin} from './fixtures.mjs'

test('D.1-A a temporary cut isolates a site without making it a permanent pocket',()=>{
  const p=landscape(21,128,128)
  const {w,r}=basin(21,{p})
  const bridges=p.sites.filter(s=>s.kind==='bridge')
  const east={x:70,y:bridges[0].y},pocket={x:87,y:1}
  assert.ok(landing(r,east)&&fixedLanding(r,east))
  assert.ok(open(r,pocket)&&!fixedLanding(r,pocket))
  closeCrossings(w,r,bridges.map(s=>s.id))
  assert.ok(!landing(r,east)&&fixedLanding(r,east))
  assert.ok(!ground(r).router.step(p.entry,east))
  assert.ok(ground(r).same(east,{x:69,y:east.y}))
  for(const q of [pocket,...bridges,{x:0,y:1},{x:-1,y:1}])assert.equal(fixedLanding(r,q),false)
  closeCrossings(w,r,[])
  assert.ok(landing(r,east)&&fixedLanding(r,east))
})
test('D.1-A missing data at a fixed site is still an error',()=>{
  const p=landscape(21,128,128)
  let missing=false
  const {r,w}=basin(21,{p,terrain:{read:(x,y)=>missing?undefined:p.read(x,y)}})
  const before=JSON.stringify(w)
  missing=true
  assert.throws(()=>fixedLanding(r,p.entry),/unavailable/)
  assert.equal(JSON.stringify(w),before)
  missing=false
  assert.ok(fixedLanding(r,p.entry))
  const authored=w.regions[0]
  assert.equal(fixedLanding(authored,{x:0,y:0}),false)
  assert.ok(fixedLanding(authored,{x:5,y:10}))
})
