// Private F06-A controls. Point at a built, unmodified R1 working directory.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync,mkdtempSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
const root=resolve("."),out=mkdtempSync(join(tmpdir(),"r1-input-"))
const imp=s=>import(pathToFileURL(join(root,s)))
const {engine,sha}=await imp('tests/forge/control.mjs')
const e=await engine(root)
const {Vault}=await imp('src/persistence/vault.ts')
const {MemoryStore}=await imp('src/persistence/database.ts')
const {openVault}=await imp('host/large/vault.mjs')
const {client}=await imp('tests/large/client.mjs')
const json=JSON.stringify,hashes=[]
mkdirSync(out,{recursive:true})
function write(name,text){
 writeFileSync(join(out,name),text)
}
function make(policy='encounters',shared=false,seed=21){
 const d=e.prepareFrontier(seed,256,'Rowan',0,0,shared,policy)
 while(!d.stage.slice()){}
 return d.finish()
}
const encode=async(w,standard)=>standard?e.encode(w):json(w)
const decode=async(raw,standard)=>standard?e.decode(raw):e.storage.decode(raw)
async function snapshot(name,w,standard=true,commands=[]){
 const tick=w.tick,raw=await encode(w,standard),a=w,b=await decode(raw,standard)
 assert.equal(await encode(b,standard),raw)
 const effects=createHash('sha256'),worlds=createHash('sha256')
 let nonempty=0
 for(let i=0;i<40;i++){
  const action={attack:i%3===0,burst:i===4,slot:i===1?0:undefined}
  const f=e.tick(a,action),g=e.tick(b,action)
  assert.deepEqual(f,g)
  assert.equal(json(a),json(b)) // omit runtime symbols holding reconstructed reader callbacks
  if(f.length)nonempty++
  effects.update(json([a.tick,f]))
  worlds.update(json([a.tick,a]))
 }
 const after=await encode(a,standard)
 assert.equal(await encode(b,standard),after)
 write(name+'.json',raw)
 hashes.push({name,standard,commands,tick,bytes:Buffer.byteLength(raw),save:sha(raw),worlds:worlds.digest('hex'),effects:effects.digest('hex'),nonempty,after:sha(after)})
}
// Old-reader safety check only. This is not a playable strict save.
{
 const raw=await e.encode(make())
 const draft=JSON.parse(raw)
 Object.assign(draft.manifest,{format:'wob-generated-2',version:2})
 draft.manifest.schemas.simulation=5
 await assert.rejects(e.decode(json(draft)),/Unsupported (generated save version or ruleset|Runescript revision)/)
 assert.throws(()=>e.storage.decode(json(draft)))
 assert.equal(await e.encode(await e.decode(raw)),raw)
}
for(const policy of ['legacy','encounters'])await snapshot(policy,make(policy))
for(const standard of [false,true])for(const path of ['ward','fury']){
 let w=standard?make():e.createWorld(21,'Rowan',0,0)
 if(!standard)for(const pack of ['moonrise','wayfarer'])w=e.storage.stagePack(w,JSON.parse(readFileSync(join(root,'content/packs/'+pack+'.json'))))
 const h=e.player(w)
 // Explicit fixture grants are test-only. All spends go through production commands.
 Object.assign(h,{level:5,points:4,mastery:12,ore:14})
 const commands=['attune-wob.moonrise:lunar','equip-wob.moonrise:gleam','learn:wob.base:wave','learn:wob.base:echo','learn:wob.wayfarer:tide','slot:0:wob.wayfarer:tide','slot:3:wob.base:echo',path,'forge:0','forge:1','forge:2']
 for(const cmd of commands)assert(e.command(w,h,cmd),cmd)
 assert.deepEqual([h.points,h.path,h.reinforcement,h.ore],[0,path,3,5])
 for(const foreign of ['learn:wob.runes:turn','slot:0:wob.runes:brand','forge:2']){
  const raw=json(w)
  assert.equal(e.command(w,h,foreign),false)
  assert.equal(json(w),raw)
 }
 await snapshot((standard?'standard':'classic')+'-'+path,w,standard,commands)
}
{
 const w=make()
 const rival=w.heroes[1]
 for(const h of [rival,e.player(w)]){Object.assign(h,{level:5,points:4});assert(e.trial(w,h))}
 assert.equal(w.duels.length,1)
 e.tick(w,{attack:true})
 assert.equal(w.duels.length,1)
 await snapshot('trial',w)
}
{
 const w=make()
 let trip=false,bolt=false
 for(let i=0;i<6000&&!(trip&&bolt);i++){
  e.tick(w)
  if(!bolt&&w.regions.some(r=>r.bolts.length)){await snapshot('bolt',await e.decode(await e.encode(w)));bolt=true}
  if(!trip&&w.heroes.some(h=>h.trip)){await snapshot('trip',await e.decode(await e.encode(w)));trip=true}
 }
 assert(trip&&bolt)
}
{
 const w=make('encounters',false,1506),watch=e.trailWatch(),visits=[],warnings=[]
 const home=w.regions[0].id
 for(let step=1;step<=1652;step++){
  const r=w.regions[1],h=e.player(w),goal=e.ground(r).sites.find(s=>s.id==='wob.frontier:'+['bridge-0','pass-0','hollow','spire'][visits.length])
  const cmd=h.regionId!==r.id?{travel:r.id}:!goal||step>=372&&step<=374?{travel:home}:{goal}
  e.tick(w,cmd)
  if(h.regionId!==r.id){if(visits.length)break;continue}
  e.signpost(r,h)
  if(goal&&!e.dist(h,goal)){visits.push(step);watch.reset();continue}
  const message=watch.observe(w,cmd.goal,cmd.travel)
  if(message){assert.match(message,/occupies/);warnings.push(step);await snapshot('occupied',await e.decode(await e.encode(w)));watch.reset()}
 }
 assert.deepEqual([warnings,visits,w.tick,e.player(w).falls],[[371],[396,492,564,844],1652,0])
}
{
 const db=new MemoryStore(),v=new Vault(db),other=new Vault(db)
 const w=make(),one=await(await v.preview(await e.encode(w))).confirm()
 e.tick(w);await one.save(w)
 const two=await other.takeover(one.id)
 e.tick(w);await two.save(w)
 const prior=new Map(db.rows)
 await assert.rejects(one.save(w))
 assert.deepEqual(db.rows,prior)
 await snapshot('winner',w)
 write('competing.json',json({writers:2,oldWriterDenied:true,rows:[...db.rows]}))
}
{
 const dir=mkdtempSync(join(tmpdir(),'f06-test-'))
 const v=await openVault(dir,{standard:true,create:()=>make('encounters',true)})
 const a=client(v.room,0),b=client(v.room,1)
 a.poll(0);b.poll(0)
 for(let i=1;i<=10;i++)assert(v.step(i))
 assert(await v.save())
 const expected=await e.encode(v.room.w)
 await v.close(false)
 const again=await openVault(dir,{standard:true})
 assert.equal(await e.encode(again.room.w),expected)
 await again.close(false)
 for(const id of [0,1]){
  const file='generation-'+id+'.json',raw=readFileSync(join(dir,file),'utf8')
  const m=JSON.parse(raw)
  await e.decode(m.body)
  write(file,raw)
 }
}
write('controls.json',json(hashes,null,2)+'\n')
console.log(hashes.map(r=>[r.name,r.tick,r.bytes,r.nonempty]))
assert.deepEqual(hashes,JSON.parse(readFileSync('tests/runes/controls.json')))
