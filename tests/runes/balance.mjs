// Practice ring, including level-one drills below the crown challenge minimum.
// "A" in cross-origin rows is always Human. Do not reclassify a double KO as an incumbent win.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {hear} from './watch.mjs'
const {start}=await import('./world.mjs')
const {command}=await import('../../src/engine.ts')
const {options,replenish}=await import('../../src/runes.ts')
const {consider}=await import('../../src/runebot.ts')
const {challenge,fight}=await import('../../src/arena.ts')
const {dist}=await import('../../src/regions.ts')
const folder=process.argv[2]
const sets={
 1:{entry:''},
 3:{precision:'12',control:'34',mixed:'13'},
 5:{tree:'1234',attack:'12pp',defend:'34gg'},
 12:{heavy:'1234ppppggg',shield:'1234pppgggg'}
}
const ledger={},cache=new Map(),worlds=[start(0),start(1)]
function make(level,race,build,path){
 const key=[level,race,build,path].join('-')
 if(!cache.has(key)){
  const w=worlds[race],h=structuredClone(w.heroes[0])
  w.heroes[0]=h
  Object.assign(h,{level,points:level-1,mastery:12,persona:'Explorer'})
  for(const token of sets[level][build]){
   if(+token){
     const n=options(h)[+token]
     assert(command(w,h,'learn:'+n.id))
     assert(command(w,h,'slot:'+(+token-1)+':'+n.id))
   }else assert(command(w,h,token==='p'?'power':'guard'))
  }
  if(path)assert(command(w,h,path))
  assert.equal(h.points,0)
  ledger[key]={level,race,build,path,slots:h.build.slots,power:h.power,guard:h.guard}
  cache.set(key,h)
  worlds[race]=start(race)
 }
 return cache.get(key)
}
const w=start(0,true)
let record,d,firstId
hear((kind,h,seq)=>{
 const r=record[+(h.id!==firstId)]
 if(kind==='cast')r.casts++
 if(kind==='hit'){
   r.first||=d.age
   r.contacts.add(seq)
 }
})
const rows=['level,rank,origins,buildA,buildB,pathA,pathB,controller,offset,incumbentA,idA,outcome,crown,ticks,hpA,hpB,firstDamage,firstRuneA,firstRuneB,castsA,castsB,unconnectedA,unconnectedB,starvedTicksA,starvedTicksB']
const pairs={},stats={}
const empty=()=>({a:0,b:0,tie:0,timeout:0})
function duel(a,b,rank,offset,incumbent,flip,controller,key){
 firstId=flip?4:1
 const heroes=[a,b].map((h,i)=>({...h,id:i?5-firstId:firstId,soul:{...h.soul},reinforcement:rank}))
 record=heroes.map(()=>({first:0,casts:0,contacts:new Set(),starve:0}))
 for(const h of heroes)w.heroes[h.id-1]=h
 d=incumbent?challenge(heroes[1],heroes[0]):challenge(...heroes)
 w.duels=[d];w.tick=offset
 const map=new Map(),[p,q]=incumbent?[...d.fighters].reverse():d.fighters
 let winner,first=''
 while(!winner){
  w.tick++
  for(const [i,h] of heroes.entries()){
   replenish(h,w.tick)
   const f=i?q:p
   if(h.soul.channel<20&&dist(p,q)<=4)record[i].starve++
   if(controller==='auto'||controller==='mixed'+i)continue
   // Same movement script for both origins. Stop on symmetric launch tiles.
   const target=i===incumbent?6:8
   map.set(h.id,consider(w,d,h,f,{goal:{x:target,y:4},attack:true}))
  }
  winner=fight(w,d,map)
  if(!first&&(p.hp<p.cap||q.hp<q.cap))first=p.hp===p.cap?'a':q.hp===q.cap?'b':'both'
 }
 const crown=winner===firstId?'a':'b'
 const outcome=p.hp<=0&&q.hp<=0?'tie':p.hp>0&&q.hp>0?'timeout':crown
 const more=[r=>r.first,r=>r.casts,r=>r.casts-r.contacts.size,r=>r.starve].flatMap(fn=>record.map(fn))
 rows.push([key,controller,offset,incumbent,firstId,outcome,crown,d.age,p.hp,q.hp,first,...more].join(','))
 const split=key.split(',')[2]
 for(const t of [stats[split]??=empty(),stats[split+controller]??=empty(),pairs[key]??=empty()])t[outcome]++
 return [outcome,d.age,p.hp,q.hp,first,...more]
}
for(const [lev,builds] of Object.entries(sets)){
 const level=+lev,paths=level===1?['']:['','ward','fury']
 for(const rank of [0,3,1,2])for(const origins of ['01','00','11']){
  for(const a of Object.keys(builds))for(const b of Object.keys(builds))
  for(const x of paths)for(const y of paths){
   if((origins!=='01'||rank===1||rank===2)&&(a!==b||x!==y))continue
   const left=make(level,+origins[0],a,x),right=make(level,+origins[1],b,y)
   const key=[level,rank,origins,a,b,x,y].join(',')
   for(const policy of ['auto','neutral','mixed0','mixed1'])for(let t=0;t<32;t++)for(let side=0;side<2;side++){
    const one=duel(left,right,rank,t,side,0,policy,key)
    const two=duel(left,right,rank,t,side,1,policy,key)
    if(policy==='neutral')assert.deepEqual(one,two)
   }
  }
 }
}
for(const t of Object.values(pairs)){
 const n=t.a+t.b
 if(!n)continue
 const z=1.96,p=t.a/n,u=(p+z*z/(2*n))/(1+z*z/n),m=z*Math.sqrt(p*(1-p)/n+z*z/4/n/n)/(1+z*z/n)
 Object.assign(t,{share:p,wilson:[u-m,u+m],review:n<32||p<.35||p>.65})
}
writeFileSync(folder+'/duels.csv',rows.join('\n')+'\n')
writeFileSync(folder+'/builds.json',JSON.stringify({ledger,stats,pairs}))
console.log(JSON.stringify({n:rows.length-1,stats}))
