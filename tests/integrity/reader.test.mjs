import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as storage from '../../src/storage.ts'
import {script} from '../ui-harness.mjs'
import {paid,packet,prior,store} from './examples.mjs'
const classic=Function(script.split('modules.app =')[0]+'return modules.storage')()
const readers=[storage,classic],raw=await paid('.')
const old=name=>readFileSync('tests/fixtures/'+name+'.json','utf8')

test('Both readers preserve v1 and all paid ranks from v2, v3 and v4 through repeated migration',async()=>{
  const v1=old('vale-v1'),v2=JSON.parse(old('f03-legacy-v2'))
  for(const r of readers){
    assert(r.decode(v1).heroes.every(h=>h.reinforcement===0))
    assert.throws(()=>r.decode(v1.replace('"heroes":','"heroes":[],"heroes":')),/Duplicate/)
  }
  for(let rank=0;rank<=3;rank++){
    v2.heroes[0].blade=rank
    for(const data of [JSON.stringify(v2),await paid(prior,rank),await paid('.',rank)]){
      const initial=JSON.parse(data),key=initial.v===4?'reinforcement':'blade'
      const expected=storage.decode(data)
      for(const r of readers){
        const pretty=JSON.stringify(Object.fromEntries(Object.entries(initial).reverse()),null,2)
        const w=r.decode(pretty)
        assert.deepEqual(w,expected)
        assert.deepEqual(r.decode(JSON.stringify(w)),expected)
        assert.equal(w.heroes[0].reinforcement,rank)
        assert.equal(w.heroes[0].ore,initial.heroes[0].ore)
        for(const index of [0,Math.floor(w.heroes.length/2),w.heroes.length-1]){
          const hero=JSON.stringify(initial.heroes[index])
          for(const n of [0,3]){
            const altered=data.replace(hero,()=>'{'+JSON.stringify(key)+':'+n+','+hero.slice(1))
            assert.notEqual(data,altered)
            assert.throws(()=>r.decode(altered),/Duplicate/)
          }
        }
      }
    }
  }
})

test('Names are local to each object, decoded exactly once and case sensitive',()=>{
  const w=JSON.parse(raw)
  w.heroes[0].memories=['雪 · "v":9 { "rev" : 0 } \\u0022 \\ \\ \n']
  const pretty=JSON.stringify(w,null,2)
  const extras=names=>'{"metadata":['+names+'],'+pretty.slice(1)
  for(const r of readers){
    const valid=extras(String.raw`{"K":1,"k":2,"\\u006b":3},{"k":1,"é":3,"e\u0301":4}`)
    assert.deepEqual(r.decode(valid).heroes,w.heroes)
    for(const pair of [['k','\\u006b'],['é','\\u00e9'],['🌊','\\ud83c\\udf0a'],['a\\"b','a\\u0022b'],['',''],['/','\\/'],['constructor','constructor']]){
      const nested=extras('{"'+pair[0]+'":0, "'+pair[1]+'" \n : {"k":0}}')
      assert.throws(()=>r.decode(nested),/Duplicate/)
    }
    assert.throws(()=>r.decode(pretty.replace('"ore"','"ore":5, "ore"')),/Duplicate/)
    assert.throws(()=>r.decode(pretty.replace('"reinforcement"','"blade":2, "reinforcement"')))
    assert.throws(()=>r.decode(pretty.replace('"v": 4','"v": 5')),{name:'NotSupportedError'})
  }
})

test('Save limits apply to decoded text. Escaped wrappers have their own bound. Malformed depth is controlled',()=>{
  const large=raw.padEnd(storage.SAVE_LIMIT)
  const escaped='{"rev":8,"world":"'+large.split('').map(c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')).join('')+'"}'
  for(const r of readers){
    assert.equal(r.decode(large).heroes[0].reinforcement,3)
    assert.throws(()=>r.decode(large+' '))
    assert.equal(r.load(store(new Map([[r.slots[0],escaped]]))).source,large)
    assert.equal(r.load(store(new Map([[r.slots[0],escaped.padEnd(6*r.SAVE_LIMIT+65)]]))),undefined)
    for(const n of [160,24000]){
      const text='{"unused": '+'['.repeat(n)+'0'+']'.repeat(n)+','+raw.slice(1)
      assert.throws(()=>r.decode(text),err=>err.name==='Error')
    }
    assert.throws(()=>r.decode(packet(1,raw)))
  }
})
