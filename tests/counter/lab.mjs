// Node-only arena adapter. The live resolver still owns legality, damage and titles.
import {registerHooks} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import contract from './contract.json' with {type:'json'}
export {contract}
export const root=resolve(process.env.ENGINE||'.')
const load=f=>import(pathToFileURL(resolve(root,f)))
const {ORDER='',OBS='1'}=process.env
const shared=ORDER.includes('common'),reverse=ORDER.includes('reverse')
const loc=a=>a.y*15+a.x
export const directions=(a,c)=>{
 let x=c.dx||0,y=c.dy||0
 if(!x&&!y&&c.goal){x=Math.sign(c.goal.x-a.x);if(!x)y=Math.sign(c.goal.y-a.y)}
 return [x,y]
}
let audit,log
globalThis.__step=(i,a,b,c,d)=>{
 const [dx,dy]=directions(a,c),x=a.x+dx,y=a.y+dy
 const want=a.move<=d.age&&Math.abs(dx)+Math.abs(dy)===1&&x>=0&&x<15&&y>=0&&y<9?y*15+x:loc(a)
 audit.intent[i]=want
 if(log)log.moves.push([i,loc(a),loc(b),want])
}
globalThis.__record=(d,actions)=>{
 const [a,b]=d.fighters.map(loc),[i,j]=audit.intent,[p,q]=audit.before
 if(i===j&&i!==p&&j!==q)audit.disputes++
 if(a===q||b===p)audit.follow++
 if(i===q||j===p)audit.pursuit++
 assert(a!==b&&!(a===q&&b===p))
 if(log)Object.assign(log,{accepted:[a,b],actions:structuredClone(actions)})
}
globalThis.__damage=(p,n,k)=>{audit.damage[(p.id===audit.h?0:3)+k]+=n}
registerHooks({load(url,context,next){
 const m=next(url,context)
 if(!url.endsWith('/src/arena.ts')&&!url.endsWith('/src/weave.ts'))return m
 let s=String(m.source)
 const sub=(a,b)=>{assert.equal(s.split(a).length,2,a);s=s.replace(a,b)}
 if(url.endsWith('/arena.ts')){
   if(ORDER){
    const a='for(const [i,a] of d.fighters.entries()){'
    sub(a,(shared?'const proposed=d.fighters.map((a,i)=>inputs.get(a.id)??bot(w,d,a,d.fighters[1-i],w.heroes[a.id-1]));':'')+
      (reverse?'for(const i of [1,0]){const a=d.fighters[i];':a))
    if(shared)sub('const cmd=inputs.get(a.id)??bot(w,d,a,b,h)','const cmd=proposed[i]')
   }
   if(OBS!=='0'){
    sub('let {dx=0,dy=0}=cmd','globalThis.__step(i,a,b,cmd,d);let {dx=0,dy=0}=cmd')
    sub('if(w.progression)duelRunes','globalThis.__record(d,actions);if(w.progression)duelRunes')
    sub('h.mastery++;b.hp-=incoming','h.mastery++;const previous=b.hp;b.hp-=incoming')
    sub('arenaOrigin(h,dist(a,b)));return','arenaOrigin(h,dist(a,b)));globalThis.__damage(b,previous-b.hp,0);return')
   }
 }else if(OBS!=='0'){
   sub('totals[d.fighters.indexOf(b)]+=defense(w,w.heroes[b.id-1],n)','const damage=defense(w,w.heroes[b.id-1],n);totals[d.fighters.indexOf(b)]+=damage;globalThis.__damage(b,damage,n===4?2:1)')
 }
 return {...m,source:s}
}})
const {start}=await load('tests/runes/world.mjs')
const {command}=await load('src/engine.ts')
const {challenge,fight}=await load('src/arena.ts')
const {options,replenish}=await load('src/runes.ts')
const w=start(0,true,21,128,true,1)
const orig=[w.heroes[0],w.heroes[3]].map(h=>structuredClone(h))
export function basis(level,build,path,rank,persona='Explorer',channel=100){
 w.tick=0;w.duels=[]
 return orig.map((v,i)=>{
  const h=structuredClone(v)
  w.heroes[h.id-1]=h
  Object.assign(h,{level,points:level-1,mastery:12,reinforcement:rank,persona})
  for(const c of build){
    if(+c){
     const n=options(h)[+c]
     assert(command(w,h,'learn:'+n.id)&&command(w,h,'slot:'+ (+c-1)+':'+n.id))
    }else assert(command(w,h,c==='p'?'power':'guard'))
  }
  if(path)assert(command(w,h,path))
  assert.equal(h.points,0)
  h.soul.channel=channel
  return h
 })
}
export function open(base,offset=0,flip=0,role=0,coords=contract.opening,ids=[1,4]){
 const pair=base.map((h,i)=>({...h,id:ids[i^flip],soul:{...h.soul,regen:h.soul.channel<100?offset+5:0}}))
 for(const h of pair)w.heroes[h.id-1]=h
 const d=challenge(pair[role],pair[1-role])
 d.fighters.forEach((p,i)=>{p.x=coords[i*2];p.y=coords[i*2+1]})
 d.residue=[];w.tick=offset;w.duels=[d]
 audit={intent:[0,0],before:[0,0],h:pair[0].id,disputes:0,pursuit:0,follow:0,damage:[0,0,0,0,0,0]}
 return {w,d,pair,audit,p:d.fighters[role],q:d.fighters[1-role]}
}
const snapshot=(d,w)=>structuredClone({fighters:d.fighters,shots:d.shots.map(s=>s.path[0]),marks:d.residue,souls:d.fighters.map(a=>w.heroes[a.id-1].soul)})
export function advance(scene,input,trace){
 const {d,w,pair,audit}=scene
 log=trace?{age:d.age+1,view:snapshot(d,w),commands:structuredClone([...input]),moves:[]}:null
 w.tick++
 for(const h of pair)replenish(h,w.tick)
 for(let i=0;i<2;i++)audit.before[i]=audit.intent[i]=loc(d.fighters[i])
 const win=fight(w,d,input)
 if(log)trace.push({...log,end:snapshot(d,w),win})
 return win
}
