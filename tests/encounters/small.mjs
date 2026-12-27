// Rebuild Big Tester's four synthetic portable worlds with a pinned engine.
// The UI drops a walk at the first warning. A retry is a separate command.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {modules,fresh} from './stops.mjs'

export const cases=[
  {seed:1006,tick:449,x:55,home:[733,741],
   before:'f280b492284fa27e8a5cc6dd570a884066398983645c241436f70d6666d94d98',
   paused:'9bdcdec9eea3104358c840ad854dcfc75ac887c3c61cb2720dd116a6ad1fff4a'},
  {seed:1007,tick:385,x:91,home:[721,717],
   before:'6939506541903726832151ac5207c3e6503a813b9e030a3700a6f075f0169560',
   paused:'296a36c2ef48580c70d9101bb35ae1aa30eeda745d8b7b7a7236f961d2e98d7b'}
]
export const digest=raw=>createHash('sha256').update(raw).digest('hex')

export async function walk(e,w,attack=true,checkpoint=0){
  const h=e.player(w),r=w.regions[1],home=w.regions[0].id,watch=e.trailWatch()
  const goal=e.ground(r).sites.find(s=>s.name==='Sun Spire')
  let entered=h.regionId===r.id,returning=entered,arrival,warning,before
  const effects=createHash('sha256'),start=w.tick,kills=h.kills
  while(w.tick<1500){
    if(w.tick===checkpoint&&checkpoint)before=await e.encode(w)
    const cmd=!entered?{travel:r.id}:returning?{travel:home,attack}:{goal,attack}
    effects.update(JSON.stringify(e.tick(w,cmd)))
    if(h.regionId!==r.id){
      if(!entered)continue
      assert(returning&&h.regionId===home)
      break
    }
    if(!entered){entered=true;continue}
    e.signpost(r,h)
    if(!returning&&!e.dist(h,goal)){arrival=w.tick;returning=true;watch.reset();continue}
    const issue=watch.observe(w,cmd.goal,cmd.travel)
    if(issue){warning=[w.tick,h.x,h.y,issue];break}
  }
  const raw=await e.encode(w)
  const result={start,arrival,warning,home:entered&&h.regionId===home?w.tick:0,
    kills:h.kills-kills,falls:h.falls,save:digest(raw),effects:effects.digest('hex')}
  return {result,raw,before}
}

export async function historical(e,c){
  const initial=await walk(e,fresh(e,c.seed,128),true,c.tick-36)
  const {before,raw:paused,result}=initial
  assert.equal(result.arrival,345)
  assert.deepEqual(result.warning,[c.tick,c.x,94,'The trail is blocked. Try another approach.'])
  assert.equal(result.home,0)
  assert.equal(result.falls,0)
  assert.equal(digest(before),c.before)
  assert.equal(result.save,c.paused)
  const cold=await walk(e,await e.decode(before))
  assert.equal(cold.raw,paused)
  assert.deepEqual(cold.result.warning,result.warning)
  const retries=[]
  for(const attack of [true,false]){
    const {result:t}=await walk(e,await e.decode(paused),attack)
    assert(!t.warning&&!t.falls)
    retries.push(t.home)
  }
  assert.deepEqual(retries,c.home)
  return {before,paused,result,retries}
}

const [mode,root,dir]=process.argv.slice(2)
if(mode==='control'){
  assert(root)
  const e=await modules(root)
  for(const c of cases){
    const record=await historical(e,c)
    if(dir){
      mkdirSync(dir,{recursive:true})
      for(const key of ['before','paused'])writeFileSync(join(dir,c.seed+'-'+key+'.json'),record[key])
    }
    console.log('SMALL_CONTROL',c.seed,JSON.stringify(record.result),record.retries)
  }
}
