import {test} from 'node:test'
import assert from 'node:assert/strict'
import {panelFor} from '../../src/runepanel.ts'
import {previewAim} from '../../src/aim.ts'
import {book,origins} from '../../src/runes.ts'
import {command,needed} from '../../src/engine.ts'
import {entry} from '../../host/large/entry.mjs'
import {runeProtocol} from '../../host/large/room.mjs'
import {start} from '../runes/world.mjs'
const panel=panelFor(book,origins,previewAim)
for(const race of [0,1])test('C.1 · one purchase, independent slot choice and aim · '+race,()=>{
 const w=start(race),h=w.heroes[0],tips=panel.advice(),[,n]=panel.list(h)
 const before=JSON.stringify(h)
 assert.match(tips.suggest(h,false),/Explore/)
 assert.match(tips.suggest(h,true),/Tap a creature/)
 tips.dismiss()
 assert.equal(tips.suggest(h,true),'')
 assert.equal(JSON.stringify(h),before)
 Object.assign(h,{level:2,points:1})
 assert.match(tips.suggest(h,true),new RegExp(race?'Brand':'Focus'))
 assert(command(w,h,'learn:'+n.id))
 assert(!command(w,h,'learn:'+n.id))
 assert.deepEqual(h.build.slots,['','','',''])
 assert.match(panel.tree(h,n.id),/Equip in empty slot · 1/)
 assert(command(w,h,'slot:1:'+n.id))
 assert.equal(h.points,0)
 assert.match(tips.suggest(h,true),/press 2/)
 const r=w.regions[0],p=JSON.stringify(h)
 assert.match(panel.preview(r,h,{x:1,y:1},n,{dir:3},0).body,/Blocked direction.*open lane/)
 assert.equal(JSON.stringify(h),p)
 h.soul.shared=5
 assert.match(panel.preview(r,h,h,n,undefined,0).body,/Recovering.*try again/)
 assert(entry(runeProtocol).includes(needed.toString()))
})
