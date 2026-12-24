import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {straight} from './fixtures.mjs'

test('D0 frozen local search stops between crossings on three connected maps',()=>{
  const trace=execFileSync(process.execPath,['tools/f05d/frozen/detour.mjs'],{encoding:'utf8'}).replaceAll('\r\n','\n')
  assert.equal(createHash('sha256').update(trace).digest('hex'),'28fd09b8b95cc0861a62c2adb791c1a7fa8c57d558bd04c87cc9e2342d276304')
  for(const {seed,direct,viaNorth} of JSON.parse(trace))console.log('D0',seed,direct,viaNorth)
})
test('D0 C2 scheduling alone interrupts a straight walk on the first regional turn after 704',()=>{
  const a=straight(100),b=straight(200),c=straight(200,100)
  console.log('D0 timer',JSON.stringify([a,b,c]))
  assert.equal(a.arrival,462)
  assert.deepEqual(b,{entered:204,deadline:704,opportunities:166,furthest:180,arrival:0,returnOrder:705,returned:1203})
  assert.equal(c.arrival,762)
  assert.equal(c.returned,1326)
})
