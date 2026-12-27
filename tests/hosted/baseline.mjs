// Original independent runners are deliberately unmodified. Use an isolated
// checkout of 3876a92 in .pin/src. Recreate its sibling out/saves from 6f7b92b.
import assert from 'node:assert/strict'
import {resolve,join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {mkdirSync,writeFileSync} from 'node:fs'
import {modules} from '../encounters/stops.mjs'
import {cases,historical,digest} from '../encounters/small.mjs'

const cwd=resolve(process.argv[2]),prior=resolve(process.argv[3])
const out=resolve(cwd,'../out'),folder=join(out,'saves')
mkdirSync(folder,{recursive:true})
const e=await modules(prior)
for(const c of cases){
  const {before,paused}=await historical(e,c)
  for(const [suffix,bytes] of [['before-'+(c.tick-36),before],[c.tick,paused]])
    writeFileSync(join(folder,'small-'+c.seed+'-'+suffix+'.wob.json'),bytes,{flag:'wx'})
}
function run(file,expected,...args){
  const p=spawnSync(process.execPath,[resolve('tests/hosted',file+'.mjs'),...args],
    {cwd,env:{...process.env,WOB_G23:prior},encoding:'utf8'})
  assert.equal(p.status,expected,p.stderr)
  return p.stdout
}
const control=run('pointer',0,'g24','all')
assert.equal(digest(control),'76f260784df6a20cfba4da04d0a4b47c082d9534e925eacecf21d0b3cb07901e')
const path=join(out,'baseline.jsonl')
writeFileSync(path,control)
const gate=run('assert-route',1,path)
assert.equal(digest(gate),'70976b07cc237b7ad1cc3ed7ea175e0d648dfee88c80065791f22f3bc4a8015a')
console.log(gate)
const rows=control.trim().split('\n').map(JSON.parse)
assert.equal(rows.length,12)
assert.deepEqual([0,1,11].map(i=>[rows[i].stop,rows[i].notice,rows[i].end]),
  [['fall',449,612],['arrived',0,425],['fall',589,664]])
assert.equal(digest(run('pointer',0,'g23','first')),'5fdfe5ba5f2fe01a28aac0b90a95184ca349069ae8dcd97ad2a8af14a68d70d4')
assert.equal(digest(run('two-click',0)),'f5e73af5f5f25e4455c152f232bee6e4cb837d6d906416089a76cb46d75c17bd')
console.log('G25 baseline verified. Two occupied targets, original arrival 411 and waypoints 573 / 459.')
