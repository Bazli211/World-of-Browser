// Never run the fingerprinted failure probe on candidate source.
import {mkdtempSync,cpSync,rmSync,readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'

const b1=resolve(process.env.WOB_B1||'.b1')
const cwd=mkdtempSync(join(tmpdir(),'wob-b1-'))
try{
  for(const file of ['src','content','tools/geography.mjs'])
    cpSync(join(b1,file),join(cwd,file),{recursive:true})
  cpSync('tools/f05c/region.mjs',join(cwd,'tools/f05c/region.mjs'))
  for(const [script,file,code] of [['check-reachability','expected',1],['placement-controls','observations',0],['component-check','components',0]]){
    const path=resolve('tests/reach/frozen')
    const result=spawnSync(process.execPath,[join(path,script+'.mjs'),'--require-connected-spawns'],{cwd,encoding:'utf8'})
    assert.equal(result.status,code,result.stderr)
    assert.equal(result.stdout,readFileSync(join(path,file+'.json'),'utf8'))
    console.log('Pinned B.1',script,'matched, exit',code)
  }
}finally{rmSync(cwd,{recursive:true,force:true})}
