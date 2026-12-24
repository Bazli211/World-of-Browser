// Produce untouched JSON streams suitable for independent comparison.
import {mkdirSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const root=process.argv[2]||process.env.WOB_D1,dir=process.argv[3]||'out/persistence'
assert.ok(root,'Pass a clean, separate checkout of a89bec7')
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
assert.equal(git('rev-parse','HEAD^{tree}'),'3cb2f9f3d1d3a2a3cd5d24e503ec69685efc65e6')
assert.equal(git('diff','HEAD','--name-only'),'')
mkdirSync(dir,{recursive:true})
for(const key of ['scale','storage-profile','runtime']){
  const raw=execFileSync(process.execPath,['--expose-gc','tests/persistence/'+key+'.mjs',resolve(root)],{maxBuffer:8e6})
  const obj=JSON.parse(raw)
  writeFileSync(join(dir,key+'.json'),raw)
  console.log(key,JSON.stringify(obj.summary??obj))
}
