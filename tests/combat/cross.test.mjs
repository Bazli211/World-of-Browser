import test from 'node:test'
import assert from 'node:assert/strict'
import {panelFor} from '../../src/runepanel.ts'
import {previewAim} from '../../src/aim.ts'
import {origins,book} from '../../src/runes.ts'
import {start} from '../runes/world.mjs'

const lens=panelFor(book,origins,previewAim)
const w=start(1),h=w.heroes[0],node=book[7]
const directions=[[0,-1],[1,0],[0,1],[-1,0]]
for(const [dir,[dx,dy]] of directions.entries())for(const edge of [true,false]){
 test('Reignite grid and coordinates match at range four · '+dir+' edge '+edge,()=>{
  const p={id:h.id,x:7+(edge?3*dx:0),y:4+(edge?0:-2*dy)}
  const mark={owner:h.id,kind:'ash',end:6,id:'1.1.0',x:p.x+4*dx,y:p.y+4*dy}
  const zone={age:5,fighters:[p],residue:[mark]}
  const view=lens.preview(zone,h,p,node,{dir,mark:mark.id},0)
  assert(!view.issue)
  const list=[...view.body.matchAll(/<i([^>]*)>/g)]
  assert.equal(list.length,121)
  const expected=[mark,...directions.map(([x,y])=>({x:mark.x+x,y:mark.y+y}))]
    .filter(b=>b.x>=0&&b.x<15&&b.y>=0&&b.y<9).map(b=>b.x+','+b.y).sort()
  const shown=list.flatMap(([_,attr],i)=>attr.includes('lit')?[(p.x+i%11-5)+','+(p.y+Math.floor(i/11)-5)]:[])
  assert.deepEqual(shown.sort(),expected)
  assert.deepEqual(view.body.match(/role="status">([^<]*)/)[1].split(' → ').sort(),expected)
  assert.equal(shown.length,edge?4:5)
 })
}
test('Expired, replaced and foreign ash cannot light the preview or enable release',()=>{
 const p={x:7,y:4,id:h.id},mark={id:'1.5.0',kind:'ash',x:11,y:4,end:24,owner:h.id}
 for(const change of [{end:23},{end:22},{id:'1.6.0'},{owner:4},{kind:'frost'}]){
   const zone={age:23,fighters:[p],residue:[{...mark,...change}]}
   const view=lens.preview(zone,h,p,node,{dir:1,mark:mark.id},0)
   assert(view.issue)
   assert.match(view.body,/data-act="release" disabled/)
   assert.doesNotMatch(view.body,/class="lit"/)
   if(change.end)assert(!view.body.includes('Ash 11,4'))
 }
})
