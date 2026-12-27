// Node 24. Start in the repository. Each process observes exactly one
// engine checkout. Arguments select a disclosed cohort and a group of routes.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {resolve} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {availableParallelism} from 'node:os'
import assert from 'node:assert/strict'
import {routes} from './survey.mjs'
import {summary,evaluate} from './score.mjs'
const run=promisify(execFile)
const [first,group,folder='cohort']=process.argv.slice(2)
assert([1,101,201,301,401,501,601,701,801,901,1001,1101,1201,1301,1401].includes(+first))
assert(['core','sites','large'].includes(group))
const select=name=>name==='large'?'large':['default','other','walk','late','later'].includes(name)?'core':'sites'
const list=Object.keys(routes).filter(name=>select(name)===group)
assert.equal(Object.keys(routes).length,20)
const queue=[]
for(const route of list)for(const policy of ['legacy','encounters']){
  for(let i=0;i<24;i+=4)queue.push({route,policy,ids:[0,1,2,3].map(j=>+first+i+j)})
}
mkdirSync(folder,{recursive:true})
const rows=[]
async function worker(){
  while(queue.length){
    const {route,policy,ids}=queue.shift()
    const ROOT=resolve(policy==='legacy'?process.env.WOB_RC1||'.rc1':'.')
    const {stdout}=await run(process.execPath,['tests/encounters/survey.mjs',policy,route,ids.join(',')],
      {env:{...process.env,ROOT,PLAIN:''}})
    const chunk=stdout.trim().split('\n').map(JSON.parse)
    assert.deepEqual(chunk.map(r=>r.seed),ids)
    assert(chunk.every(r=>r.route===route&&r.policy===policy))
    rows.push(...chunk)
  }
}
await Promise.all(Array.from({length:Math.min(4,availableParallelism())},worker))
rows.sort((a,b)=>a.route.localeCompare(b.route)||a.policy.localeCompare(b.policy)||a.seed-b.seed)
writeFileSync(resolve(folder,'trips.jsonl'),rows.map(r=>JSON.stringify(r)+'\n').join(''))
const scores={}
for(const name of list){
  const selected=policy=>rows.filter(r=>r.route===name&&r.policy===policy)
  const control=summary(selected('legacy')),candidate=summary(selected('encounters'))
  assert(control.n===24&&candidate.n===24)
  const pauses=selected('encounters').filter(r=>r.pause).map(r=>[r.seed,r.pause])
  const check=evaluate(name,control,candidate)
  const controlPauses=selected('legacy').filter(r=>r.pause).map(r=>[r.seed,r.pause])
  scores[name]={control,candidate,pauses,controlPauses,...check}
  console.log('G21_SURVEY',first,name,JSON.stringify(scores[name]))
  if(check.issues.length)process.exitCode=1
}
writeFileSync(resolve(folder,'scores.json'),JSON.stringify(scores,null,2)+'\n')
