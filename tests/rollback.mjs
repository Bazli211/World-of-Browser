// Use the separate, pinned writers and actual HTML readers. No version edits.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
import {previous,previousStorage,prior,release,releaseStorage,pin} from './civ-reference.mjs'
import {harness} from './ui-harness.mjs'
import {decode,load,rollbackKey,slots} from '../src/storage.ts'
import {room} from '../host/server.mjs'
const store=map=>({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)})
for(const [engine,reader,path] of [[previous,previousStorage,prior],[release,releaseStorage,pin]]){
  const oldPage=readFileSync(join(path,'index.html'),'utf8').split('<script>')[1].split('</script>')[0]
  const oldHost=await import(pathToFileURL(join(path,'host/server.mjs')))
  const {bundled}=await import(pathToFileURL(join(path,'src/regions.ts')))
  const w=engine.createWorld(42,'Rowan',0,1)
  engine.install(w,bundled)
  engine.switchHero(w,{name:'Mira',race:1,affinity:2},'auto')
  engine.switchHero(w,{id:1},'auto')
  const original=new Map()
  for(let i=1;i<=1800;i++){
    engine.tick(w,{},new Map([[4,{}]]))
    if(i>=1799)reader.save(store(original),w)
  }
  const raw=JSON.stringify(w)
  if(engine===release)assert.equal(raw+'\n',readFileSync(new URL('./fixtures/room-051.json',import.meta.url),'utf8'))
  for(const event of ['autosave','menu','blur']){
    const memory=new Map(original)
    const ui=harness(memory)
    assert.deepEqual(memory,original)
    ui.click('resume')
    assert.equal(memory.get(rollbackKey),raw)
    if(event==='autosave')ui.advance(50)
    else if(event==='menu')ui.key('Escape')
    else ui.events['window:blur']()
    for(const k of reader.slots)assert.equal(memory.get(k),original.get(k))
    assert.ok(slots.every(k=>memory.has(k)))
    assert.deepEqual(reader.load(store(memory)).w,w)
    const live=load(store(memory)).w
    assert.equal(live.civ.v,3)
    assert.equal(live.tick,event==='autosave'?1850:1800)
    const reopened=harness(memory)
    const before=new Map(memory)
    reopened.click('previous');reopened.click('original-0')
    assert.deepEqual(memory,before)
    const file=reopened.downloads[0]
    assert.equal(await file.text(),raw)
    const restored=harness(new Map(),1280,undefined,oldPage)
    restored.el('import').files=[file]
    await restored.el('import').onchange()
    assert.match(restored.el('modal').innerHTML,/confirmImport/)
    restored.click('confirmImport')
    assert.deepEqual(reader.load(store(restored.memory)).w,w)
  }
  const dir=mkdtempSync(join(tmpdir(),'wob-rollback-')),file=join(dir,'room.wob.json')
  try{
    writeFileSync(file,raw)
    const game=room({file})
    game.seats[0].last=Date.now()
    game.step();game.persist()
    const backup=readFileSync(file+'.pre-civ3','utf8')
    assert.equal(backup,raw)
    assert.equal(decode(readFileSync(file,'utf8')).tick,1801)
    const restored=join(dir,'restored.wob.json')
    writeFileSync(restored,backup)
    const old=oldHost.room({file:restored})
    assert.deepEqual(old.seats.map(s=>s.id),[1,4])
    old.seats[0].last=Date.now()
    old.step();old.persist()
    engine.tick(w,{},new Map([[4,{}]]))
    assert.deepEqual(reader.decode(readFileSync(restored,'utf8')),w)
    assert.equal(readFileSync(file+'.pre-civ3','utf8'),raw)
  }finally{rmSync(dir,{recursive:true,force:true})}
  console.log('PASS · rollback',engine===release?'0.5.1':'0.5.0','autosave, menu, blur, original HTML reimport and host restart')
}
