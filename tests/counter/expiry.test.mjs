import test from 'node:test'
import assert from 'node:assert/strict'
import {basis,open,advance} from './lab.mjs'
import {panelFor} from '../../src/runepanel.ts'
import {origins,book,options} from '../../src/runes.ts'
import {previewAim,warning} from '../../src/aim.ts'
const ui=panelFor(book,origins,previewAim)
const base=basis(3,'12','',0)
for(const [dir,[dx,dy]] of [[0,-1],[1,0],[0,1],[-1,0]].entries())for(const role of [0,1]){
 test('Ash expiry · direction '+dir+' role '+role,()=>{
  for(let t=39;t<=43;t++){
   const s=open(base,0,0,role)
   const {p,q,pair:[a,b],d}=s
   Object.assign(q,{x:7,y:4-2*dy});Object.assign(p,{x:q.x+5*dx,y:q.y+5*dy})
   const tick=(cmd={})=>advance(s,new Map([[a.id,{}],[b.id,cmd]]))
   const [_,brand,reignite]=options(b)
   tick({slot:0,expected:brand.id,aim:{dir}})
   while(d.age<t)tick()
   const m=d.residue[0],aim={dir,mark:b.id+'.1.0'}
   if(t<43)assert.equal(m.end,43)
   const view=ui.preview(d,b,q,reignite,aim,t)
   assert.equal(!!view.issue,t===43)
   assert.equal(view.body.includes('still costs 25 Blight'),t===40||t===41)
   assert.equal(view.body.includes('before the next cast'),t===42)
   const hp=p.hp,seq=b.soul.seq
   tick({slot:1,expected:reignite.id,aim})
   assert.equal(b.soul.seq,seq+Number(t<=41))
   const c=b.soul.pending
   if(c)assert.equal(c.balance-b.soul.channel,25)
   tick()
   if(c)assert.equal(warning(d,b,q,reignite,c).length,t===41?0:5)
   tick()
   assert.equal(hp-p.hp,t===39?17:0)
  }
 })
}
test('Quiet regional clock, stale mark, replacement and owner',()=>{
 const z={clock:14,residue:[{id:'a',x:1,y:1,kind:'ash',owner:4,end:17}]}
 const cast={aim:{mark:'a'},due:18,cells:[{x:1,y:1}]}
 const check=()=>warning(z,base[1],{},options(base[1])[2],cast).length
 assert.equal(check(),1)
 const hint=()=>ui.ashHint(z.residue[0],z.clock,25)
 assert.match(hint(),/impact/)
 assert.match(hint(),/impact/)
 z.residue[0].owner=3
 assert.equal(check(),0)
 Object.assign(z.residue[0],{owner:4,id:'b'})
 assert.equal(check(),0)
 z.clock=17
 assert.equal(hint(),'')
})
