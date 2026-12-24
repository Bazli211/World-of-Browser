// The unmodified probes resolve modules from the reviewed C2 checkout.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const cwd=process.env.WOB_C2||'.c2'
for(const [name,sha] of Object.entries({
  detour:'28fd09b8b95cc0861a62c2adb791c1a7fa8c57d558bd04c87cc9e2342d276304',
  extra:'1ec9b671aee36cf9db2c6701d70dd13209c5c34c0eb039e825835b2408080609',
  timer:'f635d1a053fca7288ab30668788e2bb5bd3e2494477b39c74da133f3e66ad4e6'
})){
  const script=fileURLToPath(new URL('./frozen/'+name+'.mjs',import.meta.url))
  const raw=execFileSync(process.execPath,[script],{cwd,encoding:'utf8'}).replaceAll('\r\n','\n')
  assert.equal(createHash('sha256').update(raw).digest('hex'),sha,name)
  console.log('C2 control',name,JSON.parse(raw).length,sha)
}
