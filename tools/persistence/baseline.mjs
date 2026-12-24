// Invoke from the candidate, passing the independent unmodified D.1 checkout.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const cwd=process.argv[2]
assert.ok(cwd,'Provide a89bec75f3cc6d05dde32d0b483e932026645792 checkout')
assert.equal(execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd,encoding:'utf8'}).trim(),'3cb2f9f3d1d3a2a3cd5d24e503ec69685efc65e6')
assert.equal(execFileSync('git',['diff','HEAD','--name-only'],{cwd,encoding:'utf8'}),'')
const kit=name=>fileURLToPath(new URL('../../tests/persistence/frozen/'+name,import.meta.url))
for(const [script,file] of [['gate','gate'],['replay','expected']]){
  const data=execFileSync(process.execPath,[kit(script+'.mjs')],{cwd,encoding:'utf8'})
  assert.deepEqual(JSON.parse(data),JSON.parse(readFileSync(kit(file+'.json'))))
  console.log(data)
}
