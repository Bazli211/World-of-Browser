// Run from a compatible World of Browser source directory, with Node 24.
// No network, new dependencies, observer hooks, altered terrain, teleports or reward edits.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const mode=process.argv[2]
assert(!mode||mode==='--control'||mode==='--previous')
const root=mode==='--previous'?process.env.WOB_G21:mode?process.env.WOB_G22:'.'
assert(root,'Specify WOB_G22 or WOB_G21 for the pinned controls')
const game=async p=>import(pathToFileURL(resolve(root,'src',p+'.ts')))
const results=[]
const {player,tick}=await game('engine'),{ground,dist}=await game('regions'),{decode,encode}=await game('persistence/codec')
const {prepareFrontier,signpost}=await game('frontier'),{trailWatch}=await game('trails')
const save=name=>readFileSync(new URL('rowan-809-'+name+'.wob.json',import.meta.url),'utf8')
function walk(w,fight=false,cold=false,south=false){
 const h=player(w),k=h.kills,f=h.falls,r=w.regions[1],{x,y}=ground(r).sites.find(s=>s.name==='Sun Spire')
 const watcher=trailWatch(),gate=w.regions[0].id,start=w.tick,level=h.level
 let entry=h.regionId===r.id?w.tick:0,sign=0,home=0,warning=null,manual=0
 for(let i=0;i<5000;i++){
  if(cold&&i%37===0)ground(r).router.evict()
  let cmd=!entry?{travel:r.id}:sign?{travel:gate}:{goal:{x,y}}
  if(entry&&fight)cmd.attack=true
  if(south&&!manual){cmd={};if(h.move<=w.tick+1){cmd.dy=1;manual++}}
  tick(w,cmd)
  if(h.falls!==f)break
  if(h.regionId!==r.id){
   if(entry){if(h.regionId===gate)home=w.tick;break}
   continue
  }
  if(!entry){entry=w.tick;continue}
  signpost(r,h)
  if(!sign&&!dist(h,{x,y})){sign=w.tick;watcher.reset();continue}
  const issue=watcher.observe(w,cmd.goal,cmd.travel)
  if(issue){warning=[w.tick,h.x,h.y,issue];break}
 }
 return {start,level,entry,sign,home,warning,manual,falls:h.falls-f,kills:h.kills-k}
}
async function check(name,w,cold=false,south=false){
 const result=walk(w,false,cold,south)
 const ok=Boolean(result.sign&&result.home&&!result.warning&&!result.falls&&!result.kills)
 results.push({name,ok,...result})
}
const d=prepareFrontier(809,256,'Rowan',0,0);while(!d.stage.slice()){}
const w=d.finish(),first=walk(w,true)
assert(first.sign&&first.home&&!first.falls&&!first.warning,'First expedition must return normally')
const between=await encode(w)
await check('fresh without reload',w)
await check('fresh with reload',await decode(between))
await check('first return import',await decode(save('first-1669')))
await check('paused import',await decode(save('quiet-1809')))
await check('paused import and cache eviction',await decode(save('quiet-1809')),true)
await check('one step south control',await decode(save('quiet-1809')),false,true)

const raw=results.map(r=>JSON.stringify(r)+'\n').join('')
process.stdout.write(raw)
assert.equal(results.length,6)
if(mode){
 const old=mode==='--previous'
 assert.equal(results.filter(r=>r.ok).length,old?6:1)
 assert.equal(createHash('sha256').update(raw).digest('hex'),old?
  'bcab6304e32c5771202f80124f08967508596ab4aad87874866cc14f47fd2b51':
  '07521efb15f6a7d4664bc8d8b0565983ce22ac8dc6eb0087a513141e85116000')
}else assert(results.every(r=>r.ok),'A peaceful second trip stopped, fell or killed a creature')
