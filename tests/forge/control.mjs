// Build fixtures using only the frozen engine. Controlled balances use normal commands.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
export async function engine(root){
  const load=path=>import(pathToFileURL(resolve(root,path)))
  return Object.assign({storage:await load('src/storage.ts')},...await Promise.all(
    ['engine','arena','regions','frontier','persistence/codec','trails'].map(n=>load('src/'+n+'.ts'))))
}
export const sha=s=>createHash('sha256').update(s).digest('hex')
export async function fixtures(root,dir){
  const e=await engine(root)
  mkdirSync(dir,{recursive:true})
  const rows=[]
  async function emit(name,w,generated=false){
    assert.equal(w.v,3)
    const raw=generated?await e.encode(w):JSON.stringify(w)
    const check=generated?await e.decode(raw):e.storage.decode(raw)
    if(generated)assert.equal(await e.encode(check),raw)
    else assert.deepEqual(check,w)
    writeFileSync(resolve(dir,name+'.json'),raw)
    rows.push({name,generated,sha:sha(raw),bytes:Buffer.byteLength(raw),tick:w.tick,
      heroes:w.heroes.map(h=>[h.id,h.blade,h.ore,h.mode,h.race,w.crowns.includes(h.id)])})
  }
  function buy(w,h,n){
    h.ore=n*3+5
    for(let i=0;i<n;i++)assert(e.command(w,h,'forge'))
    assert.equal(h.blade,n)
  }
  for(let rank=0;rank<=3;rank++){
    let w=e.createWorld(2026,'Rowan',rank%2,rank)
    e.install(w,e.bundled)
    for(const id of ['moonrise','wayfarer'])w=e.storage.stagePack(w,JSON.parse(readFileSync(resolve(root,'content/packs/'+id+'.json'))))
    const h=e.player(w)
    buy(w,h,rank)
    await emit('rank-'+rank,w)
    Object.assign(h,{level:12,points:11})
    assert(e.trial(w,h))
    e.tick(w,{attack:true})
    await emit('trial-'+rank,w)
    const d=e.prepareFrontier(21,128,'Rowan',rank%2,rank,true)
    while(!d.stage.slice()){}
    w=d.finish()
    buy(w,w.heroes[0],rank)
    buy(w,w.heroes[3],3-rank)
    await emit('seats-'+rank,w,true)
  }
  const w=e.createWorld(301,'Rowan',0,0)
  for(const [i,name]of ['Mira','Arden','Kara','Gale','Rune','Zia','Ali'].entries()){
    buy(w,e.player(w),i%4)
    assert(e.switchHero(w,{name,race:i%2,affinity:i%4},i%2?'dormant':'auto'))
  }
  await emit('roster',w)
  let bolt=false
  while(w.tick<15000){
    e.tick(w)
    if(!bolt&&w.regions[0].bolts.length){await emit('in-flight',w);bolt=true}
    if(bolt&&w.heroes.length===12&&w.crowns.every(Boolean))break
  }
  assert(bolt&&w.heroes.length===12&&w.crowns.every(Boolean))
  await emit('rulers',w)
  for(const file of ['vale-v1','f03-legacy-v2','room-051']){
    const raw=readFileSync(resolve(root,'tests/fixtures/'+file+'.json'),'utf8')
    const before=e.storage.decode(raw)
    writeFileSync(resolve(dir,file+'.json'),raw)
    rows.push({name:file,sha:sha(raw),bytes:Buffer.byteLength(raw),tick:before.tick,heroes:before.heroes.map(h=>[h.id,h.blade,h.ore])})
  }
  writeFileSync(resolve(dir,'catalogue.json'),JSON.stringify(rows,null,2))
  console.log('Old writer fixtures',rows.length,'rulers',w.crowns,'roster',w.heroes.length,'at',w.tick)
  return rows
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)await fixtures(process.argv[2],process.argv[3])
