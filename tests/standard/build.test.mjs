import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {edition} from '../../tools/edition.mjs'
import {bundle} from '../../tools/persistence/build.mjs'

test('G1 edition markers reject malformed, nested and mismatched branches',()=>{
  const a='/* #standard',b='#classic */',c='// #end',d='#end */'
  for(const sample of [[a],[a,a,d,d],[b,c],[a,b,b,c],[a,c],[a,b,d],[c],[d],[a+' xx',d]]){
    for(const standard of [false,true])assert.throws(()=>edition(sample.join('\n'),standard),/edition/)
  }
  for(const flag of [false,true])assert.equal(edition([a,'S',b,'C',c].join('\n'),flag),flag?'S':'C')
})
test('G1 active dependency cycles fail before script emission',()=>{
  const cwd=process.cwd(),dir=mkdtempSync(join(tmpdir(),'edition-'))
  try{
    process.chdir(dir)
    mkdirSync('src')
    writeFileSync('src/app.ts',"import {b} from './child.ts'\nexport const a=b")
    writeFileSync('src/child.ts',"import {a} from './app.ts'\nexport const b=a")
    assert.throws(()=>bundle('src/app.ts'),/Unsupported dependency app/)
  }finally{process.chdir(cwd);rmSync(dir,{recursive:true,force:true})}
})
test('G1 rebuilt Standard is standalone, deterministic and excludes Classic startup',()=>{
  const folder=mkdtempSync(join(tmpdir(),'edition-'))
  try{
    const file=join(folder,'game.html')
    execFileSync(process.execPath,['tools/standard.mjs',file])
    const s=readFileSync(file,'utf8')
    assert.equal(s,readFileSync('Standard.html','utf8'))
    assert.match(s,/wob-standard-v1/)
    assert.doesNotMatch(s,/load\(localStorage\)|save\(localStorage,|serviceWorker|@import|<(script|link|img)\b[^>]*(src|href)=["']https?:/i)
    assert.doesNotMatch(readFileSync('index.html','utf8'),/wob-standard-v1/)
  }finally{rmSync(folder,{recursive:true,force:true})}
})
