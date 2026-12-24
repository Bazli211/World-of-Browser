// One isolated process per layout. Avoid interleaving engine probes.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const layouts=['together','apart','regions','arena']
await Promise.all(layouts.map(async layout=>{
  const child=spawn(process.execPath,['tests/large/layouts.mjs',layout],{stdio:'inherit'})
  const [code]=await once(child,'exit')
  assert.equal(code,0,layout)
}))
