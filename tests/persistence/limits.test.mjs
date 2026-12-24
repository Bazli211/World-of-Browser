import assert from 'node:assert/strict'
import test from 'node:test'
import {measure,encode,decode,digest,lengthOf,FILE_LIMIT} from '../../src/persistence/codec.ts'
import {basin} from './world.mjs'
import {SAVE_LIMIT} from '../../src/storage.ts'

test('E5 portable budget counts UTF-8 bytes separately from UTF-16 body and Classic limits',async()=>{
  assert.equal(SAVE_LIMIT,512000)
  assert.deepEqual(measure(Array(65).fill('a')),Array(65).fill(1))
  assert.throws(()=>measure(Array(66).fill('a')))
  const near='界'.repeat(512000)
  assert.equal(measure([near])[0],1536000)
  assert.throws(()=>measure([near+'a']))
  assert.equal(measure([near,near,'🗺'.repeat(256000)]).reduce((a,b)=>a+b),4096000)
  assert.throws(()=>measure([near,near,'🗺'.repeat(256000),'1']))
  await assert.rejects(decode(' '.repeat(FILE_LIMIT)),SyntaxError)
  await assert.rejects(decode(' '.repeat(FILE_LIMIT+1)),/large/)
  await assert.rejects(decode('界'.repeat(FILE_LIMIT/3+1)),/large/)
})

test('E5 multibyte, escaped text, malformed JSON, damaged bodies, duplicate and future metadata',async()=>{
  const {w}=basin(1)
  w.heroes[0].name='阿登'
  w.news.unshift({time:0,msg:'北岸 🗺 "旅程"\n\\'})
  const raw=await encode(w)
  assert.ok(raw.length<lengthOf(raw))
  assert.equal(await encode(await decode(raw)),raw)
  await assert.rejects(decode(raw.slice(0,-1)))
  await assert.rejects(decode(raw.replace('"version":1','"version":1,"version":1')))
  await assert.rejects(decode(raw.replace('北岸','北区')))
  for(const edit of [
    obj=>obj.bodies.push(obj.bodies[0]),obj=>obj.bodies.reverse(),obj=>obj.bodies.pop(),
    obj=>obj.manifest.files[0].bytes++,obj=>obj.manifest.files[1].revision++,
    obj=>obj.manifest.files[0].id='maps',obj=>obj.manifest.files[1].kind='simulation',
    obj=>obj.manifest.files.reverse(),obj=>obj.manifest.files.push(obj.manifest.files[0]),
    obj=>obj.manifest.schemas.politics++,obj=>obj.manifest.token='identity',obj=>obj.manifest.version++,
    obj=>obj.manifest.files[0].url='https://example.invalid',obj=>obj.manifest.files[0].hash='0'.repeat(64)
  ]){
    const candidate=JSON.parse(raw)
    edit(candidate)
    candidate.checksum=await digest(JSON.stringify(candidate.manifest))
    await assert.rejects(decode(JSON.stringify(candidate)),String(edit))
  }
})
