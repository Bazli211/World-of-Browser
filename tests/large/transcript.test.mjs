import {specimen} from './transcript.mjs'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
test('F8 published illustrative transcript is executable, without real credentials',async()=>{
  const lines=await specimen()
  assert.deepEqual(JSON.parse(JSON.stringify(lines)),JSON.parse(readFileSync('docs/frontier-4.json')))
  assert.equal(lines[3].response.r,lines[4].response.r)
  assert.deepEqual(lines[3].response,lines[4].response)
})
