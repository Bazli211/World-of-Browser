import test from 'node:test'
import assert from 'node:assert/strict'
import {basin} from './fixtures.mjs'
import {choose,visit} from '../../src/discovery.ts'
import {ground} from '../../src/regions.ts'
import {landscape} from '../../src/landscape.ts'

test('D4 known sites need a local approach, novelty and danger affect selection',()=>{
  const {r,h}=basin(21,{p:landscape(21,256,256)})
  const sites=ground(r).sites
  const home=sites.find(s=>s.kind==='gate')
  Object.assign(h,{x:home.x,y:home.y,regionId:r.id})
  const look=()=>{
    const s={heading:-1,segments:0,site:'',label:'',why:''}
    choose(r,h,s)
    return s.site
  }
  assert.equal(look(),'')
  assert.ok(h.notes.known.length<sites.length)
  assert.ok(!h.notes.known.some(id=>id.endsWith(':pass-0')))
  sites.push({x:24,y:8,id:'test.map:near',name:'Near',kind:'landmark'},
    {x:33,y:8,id:'test.map:far',name:'Far',kind:'landmark'})
  assert.equal(look(),'test.map:near')
  const visitor=r.beasts[0]
  Object.assign(visitor,{x:24,y:8,spawn:0,hp:24})
  assert.equal(look(),'test.map:far')
  visitor.spawn=40
  visit(h,'test.map:near')
  assert.equal(look(),'test.map:far')
  for(let i=0;i<100;i++)visit(h,'test.map:entry-'+i)
  assert.equal(h.notes.visited.length,24)
})
