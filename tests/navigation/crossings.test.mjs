import test from 'node:test'
import assert from 'node:assert/strict'
import {landscape} from '../../src/landscape.ts'
import {crossings,eastSite} from './crossings.mjs'

const p=landscape(21),[north,central,south]=p.sites.filter(s=>s.kind==='bridge')
function follow(tracker,span,offsets,start=1){
  for(const [i,d] of offsets.entries())tracker.observe({x:span.x+d,y:span.y},start+3*i)
}
test('D.1-D seed 21 Warden discovers South Bridge, then goes back west',()=>{
  const track=crossings(p)
  follow(track,south,[-2,-1,0,-1,-2],3657)
  assert.equal(track.contact,3660)
  assert.deepEqual(track.events,[])
})
test('D.1-D a paused crossing and a return over a different span each count once',()=>{
  const track=crossings(p)
  follow(track,north,[-2,-1,0,0,-1,0,1,2,2])
  follow(track,central,[2,1,0,-1,-2],30)
  assert.deepEqual(track.events,[{id:north.id,tick:22,east:true},{id:central.id,tick:42,east:false}])
  for(const [d,expected] of [[-2,false],[0,false],[2,false],[3,true]])
    assert.equal(eastSite(p,{x:north.x+d,y:north.y}),expected)
})
test('D.1-D a skipped tile or a transfer between spans cannot complete a crossing',()=>{
  const track=crossings(p)
  follow(track,north,[-2,-1,1,2,-2,-1,0])
  follow(track,central,[1,2],30)
  assert.deepEqual(track.events,[])
})
test('D.1-D a river bend lets a traveller enter North Bridge from a dry side tile',()=>{
  const track=crossings(p)
  const bank={x:468,y:199}
  assert.equal(p.read(bank.x,bank.y),'.')
  track.observe(bank,1449)
  follow(track,north,[-1,0,1,2],1452)
  assert.deepEqual(track.events,[{id:north.id,tick:1461,east:true}])
})
