import test from 'node:test'
import assert from 'node:assert/strict'
import {engine} from './control.mjs'
import {listen} from '../encounters/observe.mjs'
import moon from '../../content/packs/moonrise.json' with {type:'json'}
const e=await engine('.')
test('Rowan hunts, pays on his first eligible visit, leaves and can be reclaimed after reloading',()=>{
  const w=e.createWorld(301,'Rowan',0,0),h=e.player(w)
  assert.equal(h.ore,0)
  assert(e.switchHero(w,{name:'Mira',race:1,affinity:0},'auto'))
  let funds,spent,left
  for(let i=1;i<=60000;i++){
    e.tick(w)
    if(h.ore>=3)funds??=i
    if(h.reinforcement)spent??=i
    if(spent&&!e.atCamp(e.region(w,h),h)){left=i;break}
  }
  assert.deepEqual([funds,spent],[265,48170])
  assert(left&&h.kills>=6)
  const copy=e.storage.decode(JSON.stringify(w))
  assert(e.switchHero(copy,{id:1},'auto'))
  const next=e.player(e.storage.decode(JSON.stringify(copy)))
  assert.deepEqual(next,{...h,mode:'active'})
  console.log('EARNED',JSON.stringify({funds,spent,left,rank:h.reinforcement,kills:h.kills,title:h.life.titles}))
})
test('Dormancy and guest ownership suppress NPC spending, tonic is the fallback',()=>{
  for(const [rank,ore,mode]of [[3,3,'auto'],[1,2,'auto'],[0,3,'auto'],[0,3,'guest'],[2,3,'dormant']]){
    const w=e.createWorld(7,'Rowan',0,0),h=e.player(w)
    Object.assign(h,{ore,gold:6,reinforcement:rank})
    assert(e.switchHero(w,{name:'Mira',race:1,affinity:1},mode==='dormant'?mode:'auto'))
    e.tick(w,{},mode==='guest'?new Map([[1,{}]]):undefined)
    const forge=mode==='auto'&&ore>=3&&rank<3,tonic=mode==='auto'&&!forge
    assert.deepEqual([h.ore,h.reinforcement,h.gold,h.potions],[ore-3*forge,rank+Number(forge),6-6*tonic,Number(tonic)])
  }
})
test('Odd and even Howler kills include boss credit, prior control and contract before turnover',()=>{
  for(const kills of [0,1]){
    const w=e.storage.stagePack(e.createWorld(1,'Rowan',0,0),moon),h=e.player(w),r=e.region(w)
    const boss=r.beasts.find(b=>b.boss)
    for(const b of r.beasts)if(b!==boss)Object.assign(b,{hp:0,spawn:80})
    Object.assign(boss,{x:h.x+1,y:h.y,hp:1})
    Object.assign(h,{ore:3,kills,contract:{place:r.id,progress:2}})
    r.influence[h.faction]=5
    r.controller=1
    const credits=[]
    listen((state,place,type,a,b,xp,gold,ore)=>{if(type==='kill'&&a.id===h.id)credits.push([gold,ore])})
    assert(e.command(w,h,'forge:0'))
    e.tick(w,{burst:true})
    listen(null)
    assert.deepEqual(credits,[[14,2+kills]])
    assert.deepEqual([h.reinforcement,h.gold,h.ore,h.contract,r.controller,boss.spawn],[1,14,2+kills,null,0,601])
    assert(e.command(w,h,'sell')&&e.command(w,h,'buy'))
    assert.deepEqual([h.gold,h.ore,h.potions],[12,1+kills,1])
  }
})
