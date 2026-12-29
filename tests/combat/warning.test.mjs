import test from 'node:test'
import assert from 'node:assert/strict'
import {start} from '../runes/world.mjs'
import {command} from '../../src/engine.ts'
import {challenge,fight} from '../../src/arena.ts'
import {options,book,origins,replenish} from '../../src/runes.ts'
import {aimFor,previewAim,warning} from '../../src/aim.ts'
import {reader} from '../../src/regions.ts'
import {panelFor} from '../../src/runepanel.ts'
import {project} from '../../host/large/view.mjs'

const xy=c=>[c.x,c.y]
const lens=panelFor(book,origins,previewAim)
for(const [race,skill] of [[0,1],[0,2],[1,0],[1,1]]){
 test('Release after target vacates first contact · '+book[5*race+skill].name,()=>{
  const w=start(race,true,21,128,true,1-race)
  const [h,b]=[w.heroes[0],w.heroes[3]],n=options(h)[skill]
  Object.assign(h,{level:3,points:2})
  for(const node of options(h).slice(1,skill+1))assert(command(w,h,'learn:'+node.id))
  if(skill)assert(command(w,h,'slot:0:'+n.id))
  for(const side of (skill===2?[-1,1]:[0]))for(const reverse of [false,true]){
   const owner=structuredClone(h),target=structuredClone(b)
   w.heroes[h.id-1]=owner;w.heroes[b.id-1]=target
   const d=challenge(...(reverse?[target,owner]:[owner,target]))
   w.duels=[d];d.residue=[]
   const [p,q]=reverse?d.fighters.slice().reverse():d.fighters
   Object.assign(p,{x:7,y:4});Object.assign(q,{x:9,y:4})
   const aim=side?{dir:1,pivot:2,turn:side}:{dir:1}
   const advance=(act,move)=>{
    ++w.tick
    for(const who of [owner,target])replenish(who,w.tick)
    assert.equal(fight(w,d,new Map([[owner.id,act],[target.id,move]])),0)
   }
   const preview=lens.preview(d,owner,p,n,aim,w.tick)
   assert.match(preview.body,/line continues/)
   assert.equal(preview.body.match(/data-tail/g).length,n.range-2)
   advance(skill?{slot:0,expected:n.id,aim}:{burst:true,aim},{})
   const paid=owner.soul.pending
   assert.deepEqual(paid.cells.map(xy),[[8,4],[9,4]])
   const views=()=>{
    const before=JSON.stringify(w)
    const read=id=>project({w,standard:true},{id,ctx:'pair'}).magic.tells
    const a=read(owner.id)
    assert.deepEqual(a,read(target.id))
    assert.deepEqual(a.map(xy),warning(d,owner,paid.origin,n,paid).map(xy))
    assert.equal(JSON.stringify(w),before)
    return a
   }
   const original=views()
   assert.equal(original.length,n.range)
   assert(original[2].beyond)
   advance(side?{guide:paid.seq}:{},side?{dy:-side}:{dx:1})
   assert.deepEqual(xy(views()[2]),xy(q))
   if(side)assert.notDeepEqual(xy(original[2]),xy(q))
   assert.equal(q.hp,q.cap)
   advance({},{})
   assert(q.hp<q.cap)
  }
 })
}
test('Terrain ends the warning, hidden pages are never read and a moving threat updates contact',()=>{
 const h={id:1,x:62,y:4},b={id:5,x:63,y:4},n=book[6]
 const z={width:128,height:100,beasts:[b],[reader]:(x,y)=>x===65?'#':'.'}
 const c=aimFor(z,h,h,n,{dir:1})
 assert.deepEqual(warning(z,h,h,n,c).map(xy),[[63,4],[64,4]])
 b.x++
 assert(!warning(z,h,h,n,c).some(q=>q.beyond))
 assert.deepEqual(c.cells.map(xy),[[63,4]])
 z[reader]=x=>{assert(x>=64);return x===65?'#':'.'}
 assert.deepEqual(warning(z,h,h,n,c,q=>q.x>=64).map(xy),[[64,4]])
 z[reader]=()=>assert.fail('remote read')
 assert.deepEqual(warning(z,h,h,n,c,()=>false),[])
})
test('A blocked bend is refused. Both turn directions terminate at the ring edge',()=>{
 const h={id:1,x:12,y:4},z={fighters:[h]},n=book[2]
 assert.equal(previewAim(z,h,h,n,{dir:1,turn:1,pivot:3}),undefined)
 for(const turn of [-1,1]){
  h.y=turn<0?1:7
  const c=previewAim(z,h,h,n,{dir:1,turn,pivot:2})
  assert.deepEqual(c.cells.map(xy),[[13,h.y],[14,h.y],[14,h.y+turn]])
 }
})
