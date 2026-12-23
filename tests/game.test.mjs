// Run the shipped script with simulated time, an in-memory document and two save slots.
// This checks the UI wiring without a browser, GPU or network. See browser.mjs for layout.
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
import test from 'node:test'
import { decode,load,slots,save } from '../src/storage.ts'
import { createWorld,player,tick,install,trial } from '../src/engine.ts'

const page=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const script=page.split('<script>')[1].split('</script>')[0]
function harness(memory=new Map(),width=1280,wobSession) {
  const events={},nodes={},draws=[]
  const context={createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    fillRect(){},clearRect(){},beginPath(){},stroke(){},strokeRect(){},arc(){},fillText(){},
    save(){},restore(){},translate(){},clip(){},rect(){},drawImage(image){draws.push(image)}}
  function node(id=''){
    const n={id,style:{},dataset:{},classList:{toggle(){}},value:'',textContent:'',innerHTML:'',
      clientWidth:id==='map'||id==='field'?840:width,clientHeight:720,
      width:560,height:336,focus(){},setAttribute(){},querySelectorAll:()=>[],
      querySelector:()=>node(),addEventListener(k,f){events[id+':'+k]=f},
      getContext(){context.canvas=n;return context},showModal(){n.open=true},close(){n.open=false}}
    return n
  }
  const el=id=>nodes[id]??=node(id)
  const document={...node('document'),getElementById:el,body:node(),createElement:()=>node()}
  const window={...node('window'),wobSession,innerWidth:width,scrollTo(){}}
  const localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}
  let raf,now=0
  const math=Object.create(Math)
  math.random=()=>2026/4294967296
  runInNewContext(script,{document,window,localStorage,structuredClone,Math:math,performance:{now:()=>now},requestAnimationFrame:f=>raf=f})
  const advance=n=>{for(let i=0;i<n;i++)raf(now+=100)}
  const key=k=>events['window:keydown']({key:k,preventDefault(){}})
  const release=k=>events['window:keyup']({key:k})
  const click=id=>events['document:click']({target:{closest:()=>({dataset:{act:id}})}})
  const create=name=>{
    el('heroName').oninput({target:{value:name}})
    el('creator').onsubmit({preventDefault(){}})
  }
  const snapshot=()=>{events['window:blur']();return load(localStorage).w}
  function point(x,y){
    el('map').getBoundingClientRect=()=>({width:767.5,height:460.5,left:1.25,top:32.5})
    events['map:click']({clientX:1.25+x*767.5,clientY:32.5+y*460.5})
  }
  return {el,advance,key,release,click,create,snapshot,memory,draws,document,point}
}
test('single-file build has no external scripts, styles or runtime requests',()=>{
  assert.doesNotMatch(page,/<script[^>]+src=|<link[^>]+href=|\bfetch\(|XMLHttpRequest|WebSocket|https?:\/\//i)
  assert.ok(script.length>30000)
})
test('offline package creates a demon, casts, pauses, switches view and resumes',()=>{
  const ui=harness()
  ui.click('race1');ui.click('elem2');ui.create('Rhea')
  assert.equal(ui.el('title').hidden,true)
  assert.match(ui.el('info').innerHTML,/Demon \/ Earth/)
  ui.key(' ');ui.advance(45);ui.release(' ')
  const before=ui.snapshot()
  assert.ok(player(before).kills>0)
  ui.key('escape');ui.advance(10)
  assert.equal(ui.snapshot().tick,before.tick)
  const old=ui.draws.at(-1)
  ui.click('view');ui.advance(2)
  assert.notEqual(ui.draws.at(-1),old)
  ui.key('a');ui.advance(5);ui.release('a')
  const saved=ui.snapshot()
  assert.ok(player(saved).x<29)
  const replay=harness(ui.memory)
  assert.match(replay.el('panel').innerHTML,/Continue journey/)
  replay.click('resume')
  assert.deepEqual(replay.snapshot(),saved)
})
test('packaged legacy flow handles roaming, dormancy and reclaim',()=>{
  const ui=harness(new Map(),390)
  ui.create('Rowan')
  ui.key('l');ui.click('auto');ui.click('newhero');ui.create('Mira')
  ui.advance(1200)
  const w=ui.snapshot()
  assert.equal(player(w).name,'Mira')
  assert.ok(w.heroes[0].level>=3)
  ui.click('legacy');ui.click('dormant');ui.click('take1')
  const resumed=ui.snapshot()
  assert.equal(player(resumed).name,'Rowan')
  assert.equal(resumed.heroes[3].mode,'dormant')
  ui.click('crowns')
  assert.match(ui.el('modal').innerHTML,/World chronicle/)
  assert.doesNotThrow(()=>decode(JSON.stringify(resumed)))
})
test('bad names and cancelled switches cannot replace a world',()=>{
  const ui=harness()
  ui.create('<script>')
  assert.equal(ui.memory.size,0)
  ui.create('Rowan')
  const original=ui.snapshot()
  ui.click('legacy');ui.click('newhero');ui.create('rowan')
  assert.match(ui.el('error').textContent,/in use/)
  ui.click('cancel')
  assert.deepEqual(ui.snapshot(),original)
})
async function chooseSave(ui,world){
  const raw=JSON.stringify(world)
  const input=ui.el('import')
  input.files=[{size:Buffer.byteLength(raw),text:async()=>raw}]
  await input.onchange()
}
test('a rejected import preserves the active world and both save slots in either view',async()=>{
  for(const ascii of [false,true]){
    const ui=harness()
    ui.create('Rowan')
    if(ascii)ui.click('view')
    ui.advance(8)
    ui.click('menu')
    const current=ui.snapshot(),before=new Map(ui.memory)
    const bad=structuredClone(current)
    bad.heroes[0].name='Wrong'
    bad.regions[0].terrain[0]=':'+bad.regions[0].terrain[0].slice(1)
    await chooseSave(ui,bad)
    assert.match(ui.el('modal').innerHTML,/Cannot import/)
    assert.doesNotMatch(ui.el('modal').innerHTML,/confirmImport/)
    assert.deepEqual(ui.memory,before)
    ui.click('close')
    assert.deepEqual(ui.snapshot(),current)
    ui.advance(1)
    assert.equal(ui.snapshot().tick,current.tick+1)
    const restored=harness(ui.memory)
    restored.click('resume')
    assert.equal(player(restored.snapshot()).name,'Rowan')
  }
})
test('import stages terrain before confirmation and recovers from a failed canvas allocation',async()=>{
  const ui=harness()
  ui.create('Rowan')
  ui.click('menu')
  const current=ui.snapshot(),before=new Map(ui.memory)
  const candidate=structuredClone(current)
  candidate.heroes[0].name='Mira'
  const makeCanvas=ui.document.createElement
  ui.document.createElement=()=>{throw Error('Test canvas unavailable')}
  await chooseSave(ui,candidate)
  ui.document.createElement=makeCanvas
  assert.match(ui.el('modal').innerHTML,/Cannot import/)
  assert.deepEqual(ui.memory,before)
  assert.deepEqual(ui.snapshot(),current)
  await chooseSave(ui,candidate)
  assert.match(ui.el('modal').innerHTML,/confirmImport/)
  assert.deepEqual(ui.snapshot(),current)
  ui.click('confirmImport')
  assert.deepEqual(ui.snapshot(),candidate)
  ui.click('view')
  ui.click('view')
  assert.deepEqual(ui.snapshot(),candidate)
})
test('Moonrise loadout, pack pet, character histories and title rendering survive a restart',()=>{
  const ui=harness()
  ui.create('Yara')
  ui.key('m');ui.click('moonrise');ui.click('install');ui.click('close')
  ui.key('k');ui.click('kit')
  for(const cmd of ['attune-wob.moonrise:lunar','pledge-wob.moonrise:watch','equip-wob.moonrise:gleam'])ui.click('kit-'+cmd)
  ui.click('close');ui.key('Escape');ui.click('pets');ui.click('pet-wob.moonrise:pip')
  ui.click('close');ui.advance(2)
  const w=ui.snapshot()
  assert.equal(player(w).faction,2)
  assert.equal(player(w).affinity,4)
  assert.equal(player(w).skill,'wob.moonrise:gleam')
  ui.key('Escape');ui.click('home');ui.advance(3)
  const restarted=harness(ui.memory)
  assert.match(restarted.el('panel').innerHTML,/Night Watch · Lunar/)
  restarted.click('resume');restarted.key('l');restarted.click('bio-2')
  assert.match(restarted.el('modal').innerHTML,/Allies and rivals/)
  restarted.click('close');restarted.key('Escape');restarted.click('pets')
  assert.match(restarted.el('modal').innerHTML,/Following you · Pip/)
  assert.deepEqual(restarted.snapshot(),w)
})
test('recovery identifies a bad snapshot without writing either slot at startup',()=>{
  const ui=harness()
  ui.create('Lumen')
  ui.memory.set(slots[1],'{')
  const copy=new Map(ui.memory)
  const resumed=harness(ui.memory)
  assert.match(resumed.el('panel').innerHTML,/Recovered a valid save/)
  assert.deepEqual(ui.memory,copy)
  resumed.click('resume')
  assert.equal(player(resumed.snapshot()).name,'Lumen')
})
test('the shipped tree separates unlocking from equipment and the hotbar survives resume',()=>{
  const w=createWorld(42,'Rain',1,1)
  Object.assign(player(w),{level:4,points:3})
  const ui=harness(new Map([[slots[0],JSON.stringify({rev:1,world:JSON.stringify(w)})]]),390)
  ui.click('resume');ui.key('k')
  assert.match(ui.el('modal').innerHTML,/class="links"/)
  ui.click('node:wob.base:block');ui.click('do-learn:wob.base:block')
  assert.match(ui.el('hot0').innerHTML,/Empty/)
  ui.click('do-slot:0:wob.base:block')
  ui.click('node:wob.base:hide');ui.click('do-learn:wob.base:hide');ui.click('do-slot:3:wob.base:hide')
  ui.click('close');ui.key('1');ui.advance(3)
  const h=player(ui.snapshot())
  assert.equal(h.points,1);assert.ok(h.build.block>0)
  assert.equal(ui.el('hot0').disabled,true)
  const other=harness(ui.memory,1366);other.click('resume')
  assert.equal(other.el('hot0').disabled,true)
  assert.match(other.el('hot3').innerHTML,/Iron Skin/)
  other.advance(45);other.click('cast:0');other.advance(1)
  assert.ok(player(other.snapshot()).build.block>h.build.block)
})
import {bundled} from '../src/regions.ts'
function crossing(before){
  const w=createWorld(42,'Rowan',0,0)
  install(w,bundled)
  for(const h of w.heroes.slice(0,2))Object.assign(h,{level:3,points:2})
  Object.assign(player(w),bundled.link.exit)
  trial(w,player(w))
  w.tick=w.regions[0].clock=before
  return decode(JSON.stringify(w))
}
function resume(w){
  const memory=new Map()
  save({getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},w)
  const ui=harness(memory)
  ui.click('resume')
  return ui
}
function arrived(ui,original){
  assert.equal(ui.el('place').innerHTML,'Ember Reach')
  const layer=ui.draws.at(-1)
  assert.notEqual(layer,original)
  assert.deepEqual([layer.width,layer.height],[464,272])
}
test('seed 42 refreshes Ember terrain on the first frame after an ordinary crossing or a simultaneous challenge',()=>{
  for(const before of [300,301])for(const ascii of [false,true]){
    let ui=resume(crossing(before))
    if(ascii)ui.click('view')
    const original=ui.draws.at(-1)
    ui.key('m');ui.click('gate-'+bundled.region.id);ui.advance(1)
    const mid=ui.snapshot()
    assert.equal(player(mid).regionId,bundled.region.id)
    assert.equal(mid.duels.length,before-300)
    if(before===300)arrived(ui,original)
    else for(const a of [ui,resume(mid)]){
      let remaining=242
      while(a.el('place').innerHTML==='Crown trial'&&remaining-->0)a.advance(1)
      arrived(a,original)
      assert.equal(player(a.snapshot()).regionId,bundled.region.id)
    }
  }
})
test('hosted UI restores the destination when a snapshot changes region and battle at once',()=>{
  for(const ascii of [false,true]){
    let receive,intent
    const ui=harness(new Map(),1280,{start:fn=>receive=fn,input:a=>intent=a,command(){}})
    const w=crossing(301)
    receive(JSON.stringify(w));ui.advance(1)
    if(ascii)ui.click('view')
    const original=ui.draws.at(-1)
    tick(w,{travel:bundled.region.id})
    receive(JSON.stringify(w));ui.advance(1)
    assert.equal(ui.el('place').innerHTML,'Crown trial')
    while(w.duels.length)tick(w)
    receive(JSON.stringify(w));ui.advance(1)
    arrived(ui,original)
    ui.point(.5,.5);ui.advance(1)
    assert.equal(intent.travel,bundled.link.from)
    ui.key('z');ui.point(.5,.5);ui.advance(1)
    assert.equal(intent.travel,bundled.link.from)
  }
})
