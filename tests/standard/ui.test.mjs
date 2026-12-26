// Unit-level DOM and canvas doubles. This never launches a browser.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compileFunction} from 'node:vm'
import {decode} from '../../src/persistence/codec.ts'
const content=readFileSync('Standard.html','utf8')
const js=content.split('<script>')[1].split('</script>')[0]

function screen(width,size){
  const nodes=new Map(),canvases=[],clicks={},events={},notices=[]
  let frame,now=0,output
  const canvas=()=>{const el={width:1,height:1}
    const c=new Proxy({canvas:el,createLinearGradient:grad,createRadialGradient:grad,measureText:()=>({width:40})},{get:(o,k)=>o[k]??(()=>{})})
    function grad(){return {addColorStop(){}}}
    el.getContext=()=>c
    canvases.push(el)
    return el
  }
  function get(id){
    if(!nodes.has(id))nodes.set(id,{...canvas(),id,dataset:{},style:{},classList:{toggle(){}},
      clientWidth:720,clientHeight:240,hidden:id==='play',value:id==='size'?String(size):'1',
      setAttribute(){},querySelector:()=>get(id+'-child'),querySelectorAll:()=>[],
      focus(){},click(){},showModal(){this.open=true},close(){this.open=false},addEventListener(){}})
    return nodes.get(id)
  }
  const doc={body:get('body'),getElementById:get,createElement:k=>k==='canvas'?canvas():get(k),addEventListener:(k,cb)=>clicks[k]=cb}
  const win={scrollTo(){},innerWidth:width,addEventListener:(k,cb)=>events[k]=cb}
  const context={crypto,TextEncoder,TextDecoder,structuredClone,setTimeout,clearTimeout,performance,AbortController,DOMException,Blob,
    URL:{createObjectURL:b=>{output=b;return 'unit-test'},revokeObjectURL(){}},
    document:doc,window:win,requestAnimationFrame:cb=>frame=cb,confirm:m=>{notices.push(m);return true}}
  context.setTimeout=(fn,ms)=>ms===10000?0:setTimeout(fn,ms)
  compileFunction(js,Object.keys(context))(...Object.values(context))
  const act=act=>clicks.click({target:{closest:()=>({dataset:{act}})}})
  const step=()=>frame(now+=100)
  const wait=async f=>{
    for(let i=0;i<6000;i++){if(f())return;await new Promise(r=>setTimeout(r,5))}
    throw Error('UI timeout '+get('modal').innerHTML+' '+get('error').textContent)
  }
  return {get,act,step,wait,canvases,notices,output:()=>output}
}
for(const [width,size] of [[390,128],[1440,1000]])test('Portable UI at '+width+'px · '+size,async()=>{
  const {get,act,step,wait,canvases,notices,output}=screen(width,size)
  assert.match(get('panel').innerHTML,/Explore the Basin/)
  get('creator').onsubmit({preventDefault(){}})
  await wait(()=>get('title').hidden)
  assert.ok(notices.some(s=>s.includes('storage unavailable')))
  assert.match(get('name').innerHTML,/Rowan · Lv. 1/)
  act('travel')
  assert.match(get('modal').innerHTML,new RegExp(size+' × '+size))
  act('gate-wob.frontier:basin')
  for(let i=0;i<30;i++)step()
  assert.equal(get('place').innerHTML,'Basin')
  act('travel')
  assert.match(get('modal').innerHTML,/Sun Spire/)
  act('trail-1')
  for(let i=0;i<30;i++)step()
  act('travel')
  assert.match(get('modal').innerHTML,/Tile 5, 10/)
  act('close')
  act('zoom');act('zoom');act('view');step()
  for(const c of canvases)assert.ok(c.width<=1280&&c.height<=768,'Large backing surface')
  act('menu');act('export')
  await wait(output)
  const w=await decode(await output().text())
  assert.equal(w.regions[1].width,size)
  assert.equal(w.heroes[0].regionId,'wob.frontier:basin')
  assert.equal(w.heroes[3].mode,'auto')
  assert.ok(w.heroes[0].notes.visited.includes('wob.frontier:ash-camp'))
  act('home')
  await wait(()=>!get('title').hidden)
  get('import').files=[output()]
  await get('import').onchange()
  await wait(()=>get('title').hidden)
  assert.equal(get('place').innerHTML,'Basin')
})
