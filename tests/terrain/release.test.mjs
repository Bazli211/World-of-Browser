import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const dir=resolve(process.env.WOB_RC2||'.rc2')
const prior=path=>readFileSync(resolve(dir,path))
test('B5 RC2, protected files and standalone growth budget',()=>{
  assert.equal(createHash('sha256').update(prior('src/engine.ts')).digest('hex'),
    '375010b6506ddc832212d78b9fb61f2c1a387b965d766db511bca2ffbcdf19da','Use the pinned f77cda2 checkout')
  for(const file of ['src/fields.ts','src/arena.ts','src/skills.ts','src/storage.ts','host/server.mjs',
    'content/base.json','content/skills.json',...['reedwater','ember','moonrise','wayfarer'].map(s=>'content/packs/'+s+'.json')]){
    const accepted=resolve(process.env.WOB_ACCEPTED||'.accepted',file)
    const changed=['src/arena.ts','src/storage.ts','host/server.mjs'].includes(file)
    const legacy=file==='src/skills.ts'?Buffer.from(readFileSync(file,'utf8').split('\n').filter(l=>!l.endsWith('// @basin')).join('\n')):readFileSync(changed?accepted:file)
    assert.ok(prior(file).equals(legacy),file+' changed from RC2')
  }
  const base=prior('index.html').length,size=readFileSync('index.html').length
  console.log('B5 HTML',JSON.stringify({base,size,growth:size-base,remaining:204800-size}))
  assert.equal(base,191423)
  assert.ok(readFileSync(resolve(process.env.WOB_ACCEPTED||'.accepted','index.html')).length<=base+2048)
  assert.ok(size<204800)
})
