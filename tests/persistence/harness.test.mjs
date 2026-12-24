import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runInNewContext} from 'node:vm'
import {build} from '../../tools/persistence/build.mjs'
import {decode,FILE_LIMIT} from '../../src/persistence/codec.ts'

// Exercise the bundled portable-only UI locally, even without a Chrome binary.
// No IndexedDB polyfill, network access, Classic storage or graphics required.
test('Offline review page can recover in memory without durable storage',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wob-e-vm-')),file=join(dir,'review.html')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const {bytes}=await build(file),html=readFileSync(file,'utf8')
  assert.equal(bytes,Buffer.byteLength(html))
  const downloads=[],nodes=new Map()
  const URL={createObjectURL(blob){downloads.push(blob);return 'blob:test'},revokeObjectURL(){}}
  const el=id=>nodes.get(id)
  for(const [,id] of html.matchAll(/\sid="(\w+)"/g)){
    nodes.set(id,{open:false,textContent:'',removeAttribute(){},showModal(){this.open=true},close(){this.open=false;this.onclose?.()}})
  }
  const document={addEventListener(){},getElementById:el,createElement:()=>({click(){}})}
  const code=html.split('<script>')[1].split('</script>')[0]
  const m=runInNewContext(code+'\nmodules',{URL,Blob,crypto,performance,TextDecoder,TextEncoder,structuredClone,
    AbortController,DOMException,document,clearInterval,setTimeout:fn=>queueMicrotask(fn)})
  await m['persistence/harness'].ready
  const click=id=>{assert.ok(!el(id).disabled,id);return el(id).onclick()}
  const choose=data=>{el('data').files=[data];return el('data').onchange()}
  assert.equal(el('mode').textContent,'Portable only')
  await click('demo')
  assert.ok(el('review').open)
  await click('confirm')
  assert.equal(el('clock').textContent,'200')
  assert.match(el('journey').textContent,/Ember Reach.*Basin/)
  await click('export')
  const at200=downloads.at(-1)
  for(let n=0;n<16;n++)click('step')
  assert.equal(el('clock').textContent,'216')
  assert.equal(el('condition').textContent,'Unsaved')
  assert.ok(el('save').disabled)
  await choose({size:FILE_LIMIT+1,arrayBuffer:()=>assert.fail('Must check size before reading')})
  assert.match(el('message').textContent,/too large/)
  await choose(new Blob([new Uint8Array([255])]))
  assert.match(el('message').textContent,/Cannot open/)
  await choose(at200)
  assert.match(el('preview').textContent,/Unsaved/)
  await click('cancel')
  await click('export')
  const final=await decode(await downloads.at(-1).text())
  assert.equal(final.tick,216)
  assert.equal(final.heroes[0].regionId,'wob.frontier:basin')
  await choose(at200)
  await click('confirm')
  assert.equal(el('clock').textContent,'200')
})
