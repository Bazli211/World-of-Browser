// Exercise the shipped offline game on a controlled animation clock.
// Deliver normal frame timestamps, with no engine or save injection.
import {chrome} from '../large/chrome.mjs'
import {mkdtemp,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'

const preload=`
let nextFrame,now=0
window.requestAnimationFrame=fn=>{nextFrame=fn;return 1}
window.advanceFrames=n=>{
  for(let i=0;i<n;i++){
    if(document.querySelector('#modal').open)throw Error(document.querySelector('#modal').innerText)
    nextFrame(now+=100)
  }
}
`
const url=pathToFileURL(resolve('Standard.html')).href
const root=await mkdtemp(join(tmpdir(),'wob-axis-'))
async function trip(tab,mobile,seed){
  const control=seed===1315,rows=[]
  const t=await tab(url,{preload,mobile,offline:true,selector:'#creator'})
  const {invoke,evaluate}=t
  if(mobile)await invoke('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
  async function wait(expression){
    const until=Date.now()+25000
    while(Date.now()<until){
      if(await evaluate('!!('+expression+')'))return
      await sleep(40)
    }
    throw Error(expression+' · '+await evaluate('document.body.innerText.slice(-580)'))
  }
  async function tap(selector){
    const p=await evaluate(`(()=>{
      const b=document.querySelector(${JSON.stringify(selector)})
      b.scrollIntoView({behavior:'instant',block:'center'})
      const r=b.getBoundingClientRect()
      return {x:r.left+r.width/2,y:r.top+r.height/2}
    })()`)
    if(mobile){
      await invoke('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]})
      await invoke('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      await sleep(100)
    }else for(const type of ['mousePressed','mouseReleased'])
      await invoke('Input.dispatchMouseEvent',{type,...p,button:'left',clickCount:1})
  }
  const modal="document.querySelector('#modal').open"
  async function choose(label,fromStop=false){
    await tap(fromStop?'#modal [data-act="travel"]':'#travel')
    await wait(modal+" && !!document.querySelector('#modal [data-act^=gate-]')")
    const id=await evaluate(`Array.from(document.querySelectorAll('#modal .row')).find(row=>row.querySelector('b')?.textContent.includes(${JSON.stringify(label)}))?.querySelector('button')?.dataset.act`)
    assert(id,label)
    await tap('#modal [data-act="'+id+'"]')
    await wait('!'+modal)
  }
  const space=type=>invoke('Input.dispatchKeyEvent',{type,key:' ',code:'Space'})
  let tick=0
  async function run(until,expected='Basin',paused=false){
    while(tick<until){
      const n=Math.min(until-tick,40)
      await evaluate('window.advanceFrames('+n+')')
      tick+=n
    }
    const row=await evaluate(`(()=>{
      const el=s=>document.getElementById(s)
      return {place:el('place').textContent,position:el('tip').textContent,
        hero:el('name').innerText,dialog:el('modal').open?el('modal').innerText:null}
    })()`)
    rows.push({tick,...row})
    assert.equal(row.place,expected)
    if(paused)assert.match(row.dialog,/Walk paused/i)
    else assert.equal(row.dialog,null)
    console.log('G251_UI',JSON.stringify({mobile,seed,...rows.at(-1)}))
    return row
  }
  const receipt=n=>wait(`document.querySelector('#saved').textContent.split(' · ').slice(0,2).join(' · ')==='Saved · ${n}'`)
  try{
    await evaluate('window.advanceFrames(1)')
    await evaluate(`document.querySelector('#seed').value='${seed}';document.querySelector('#size').value='${control?128:256}'`)
    await tap('#creator button[type=submit]')
    await wait("document.querySelector('#title').hidden")
    await receipt(0)
    await choose('Basin')
    await run(11)
    await receipt(11)
    if(control){
      await choose('Sun Spire')
      await run(145,'Basin',true)
      await receipt(145)
      await choose('The Vale',true)
      await run(147)
      await choose('Sun Spire')
      assert.match((await run(411)).position,/^95, 101 ·/)
    }else{
      await choose('Central Bridge')
      await space('keyDown')
      assert.match((await run(517)).position,/^102, 123 ·/)
      await space('keyUp')
    }
    await choose('The Vale')
    if(!control){
      await space('keyDown')
      assert.match((await run(545)).position,/^116, 123 ·/)
      assert.match((await run(546)).hero,/Lv\. 2/i)
      assert.match((await run(569)).position,/^104, 123 ·/)
    }
    await run(control?777:989,'The Vale')
    if(!control)await space('keyUp')
    await receipt(tick)
    console.log('G251_RETURN',JSON.stringify({mobile,seed,tick,stops:rows.filter(r=>r.dialog).map(r=>r.tick)}))
  }finally{await t.close()}
}
try{
  for(const mobile of [false,true]){
    await chrome(join(root,mobile?'mobile':'desktop'),async tab=>{
      for(const seed of [1305,1315])await trip(tab,mobile,seed)
    })
  }
}finally{await rm(root,{force:true,recursive:true})}
