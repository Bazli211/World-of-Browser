// Freeze the exact C portable outputs, including reopening an in-flight cast.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {screen} from '../standard/screen.mjs'
import {encode,decode} from '../../src/persistence/codec.ts'
import {tick} from '../../src/engine.ts'
import {start} from '../runes/world.mjs'
const control=process.argv.includes('--control')
const rows=[]
for(const race of [0,1]){
 const rune=race?'Emberheart':'Breathcaller'
 const data=readFileSync('practice/'+rune+'.wob.json','utf8')
 const w=await decode(data)
 let hurt
 while(w.duels.length&&w.tick<50){
   tick(w,{})
   if(w.duels[0]?.fighters[0].hp<90)hurt??=w.tick
 }
 assert.deepEqual([hurt,w.tick],[9,race?28:37])
 for(const width of [390,1360]){
  async function load(raw){
   const ui=screen(width,128),{act,get,wait,step}=ui
   act('strict')
   get('import').files=[new Blob([raw])]
   await get('import').onchange()
   await wait(()=>get('title').hidden)
   await new Promise(r=>setImmediate(r))
   if(control||raw===campaign){
     if(raw!==flight)assert.match(get('notice').textContent,/Press M for Basin/)
     assert(!get('modal').open)
   }else{
     assert.match(get('modal').innerHTML,new RegExp(rune))
     assert.match(get('modal').innerHTML,raw===flight?/Resume fight/:/Ready/)
     assert(!get('notice').textContent)
     act('close')
     for(let j=0;j<100;j++)step()
     assert(get('modal').open)
     act('ready')
     assert(!get('modal').open)
   }
   return ui
  }
  let flight
  const campaign=await encode(start(race,false,21,128))
  await load(campaign)
  for(const mode of ['idle','cast','resume']){
    const {act,get,step,wait,output}=await load(mode==='resume'?flight:data)
    if(mode==='cast'){step();step();act('cast:0');act('face1');act('release')}
    for(let i=0;i<(mode==='idle'?50:mode==='cast'?1:3);i++)step()
    act('menu');act('export');await wait(output)
    const result=await output().text(),copy=await decode(result)
    assert.equal(copy.tick,mode==='idle'?50:mode==='cast'?3:6)
    if(mode==='cast'){assert(copy.heroes[0].soul.pending);flight=result}
    rows.push([rune,width,mode,copy.tick,createHash('sha256').update(result).digest('hex')])
  }
 }
}
if(!control)assert.deepEqual(rows,JSON.parse(readFileSync('tests/counter/entry-C.json')))
console.log(JSON.stringify(rows,null,1))
