// Disposable prepared adventurers. All allocations, pledges and trials use commands.
import {start} from '../runes/world.mjs'
import {command,tick} from '../../src/engine.ts'
import {options} from '../../src/runes.ts'
import {factionsIn} from '../../src/extensions.ts'
import {encode,decode} from '../../src/persistence/codec.ts'
import {writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const out=process.argv[2]||'practice'
mkdirSync(out,{recursive:true})
for(const race of [0,1]){
 const w=start(race,false,21,128)
 const h=w.heroes[0],b=w.heroes.find(a=>!a.owned&&a.race!==race)
 for(const a of [h,b]){
  Object.assign(a,{level:5,points:4,mastery:12})
  for(const [slot,n] of options(a).slice(1).entries()){
   assert(command(w,a,'learn:'+n.id))
   assert(command(w,a,'slot:'+slot+':'+n.id))
  }
  assert.equal(a.points,0)
 }
 assert(command(w,h,'pledge-'+factionsIn(w)[b.faction].id))
 assert(command(w,b,'trial'))
 assert(command(w,h,'trial'))
 const d=w.duels[0]
 assert.deepEqual(d.fighters.map(p=>[p.x,p.y,p.cap]),[[2,4,90],[12,4,90]])
 const raw=await encode(w)
 const name=race?'Emberheart':'Breathcaller'
 const v=await decode(raw)
 assert.equal(await encode(v),raw)
 writeFileSync(out+'/'+name+'.wob.json',raw)
 for(let i=0;i<50&&v.duels.length;i++){
   const a=i===0?{dx:1}:i===1?{slot:0,expected:h.build.slots[0],aim:{dir:1}}:{attack:true}
   assert.deepEqual(tick(v,a),tick(w,a))
   if(i===0)assert.equal(v.duels[0].fighters[0].x,3)
   if(i===1)assert.equal(v.heroes[0].soul.pending.id,h.build.slots[0])
 }
 assert.equal(await encode(v),await encode(w))
 console.log(name,h.id,b.id,createHash('sha256').update(raw).digest('hex'),v.tick)
}
