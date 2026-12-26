// Launch the unmodified standalone file. Instrument the browser, not the engine.
import {chrome} from '../large/chrome.mjs'
import {mkdtemp,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'

const url=pathToFileURL(resolve(process.env.WOB_STANDARD||'Standard.html')).href
const preload=`
window.answers=[];window.questions=[];window.samples=[];window.surfaces=[]
window.confirm=m=>{questions.push(m);return answers.shift()??true}
const raf=window.requestAnimationFrame.bind(window)
window.requestAnimationFrame=fn=>raf(t=>{
  const start=performance.now()
  fn(t)
  if(document.querySelector('#place')?.textContent==='Basin')samples.push(performance.now()-start)
})
const image=CanvasRenderingContext2D.prototype.drawImage
CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
  if(this.canvas.id==='map'&&source instanceof HTMLCanvasElement)surfaces.push([source.width,source.height])
  return image.call(this,source,...args)
}
`
const opts={selector:'#creator',preload,offline:true}
async function wait(t,expr){
  const until=Date.now()+25000
  do{if(await t.evaluate('!!('+expr+')'))return;await sleep(40)}while(Date.now()<until)
  throw Error('Waiting for '+expr+' · '+await t.evaluate('document.body.innerText.slice(-460)'))
}
async function key(t,key){
  for(const type of ['keyDown','keyUp'])await t.invoke('Input.dispatchKeyEvent',{type,key})
}
async function tap(t,selector,mobile=false){
  const {x,y}=await t.evaluate(`(()=>{
    const e=document.querySelector(`+JSON.stringify(selector)+`)
    e.scrollIntoView({block:'center',behavior:'instant'})
    const r=e.getBoundingClientRect()
    return {x:r.left+r.width/2,y:r.top+r.height/2}
  })()`)
  if(mobile){
    await t.invoke('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    await t.invoke('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await sleep(100)
  }else for(const type of ['mousePressed','mouseReleased'])
    await t.invoke('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1})
}
async function capture(t,name){
  const {data}=await t.invoke('Page.captureScreenshot',{format:'jpeg',quality:65})
  for(const [i,part] of data.match(/.{1,2400}/g).entries())console.log('G_CAPTURE',name,i,part)
}
async function start(t,size,mobile=false){
  await t.evaluate(`document.querySelector('#seed').value='1';document.querySelector('#size').value='`+size+`'`)
  await tap(t,'#creator button[type=submit]',mobile)
  await wait(t,"document.querySelector('#title').hidden")
  assert.match(await t.evaluate("document.querySelector('#name').innerText"),/Lv\. 1/)
}
async function walk(t,selector,mobile=false){
  if(mobile)await tap(t,'#travel',true)
  else await key(t,'m')
  await wait(t,"document.querySelector('#modal').open")
  await tap(t,selector,mobile)
  await wait(t,"!document.querySelector('#modal').open")
}
const basin="document.querySelector('#place').textContent==='Basin'"
const saved="document.querySelector('#saved').textContent.startsWith('Saved · ')"
async function field(tab,mobile){
  const t=await tab(url,{...opts,mobile,blocked:true})
  if(mobile)await t.invoke('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
  assert.equal(await t.evaluate("document.querySelector('#size').value"),'256')
  await t.evaluate("localStorage.setItem('wob.world.v3.civ3.a','kept')")
  await capture(t,mobile?'phone-start':'start')
  await start(t,mobile?256:1000,mobile)
  assert.match(await t.evaluate('questions.join(" ")'),/storage unavailable/i)
  await walk(t,'[data-act="gate-wob.frontier:basin"]',mobile)
  await wait(t,basin)
  await wait(t,"document.querySelector('#saved').textContent.includes('Portable')")
  for(let mode=0;mode<2;mode++){
    for(const cols of mobile?[21,15,27]:[35,25,45]){
      await wait(t,"document.querySelector('#map').width==="+cols*16)
      await sleep(150)
      if(cols===(mobile?21:35))await capture(t,(mobile?'phone':'desk')+(mode?'-ascii':'-pixel'))
      await tap(t,'#zoom',mobile)
    }
    await tap(t,'#menuButton',mobile)
    await tap(t,'[data-act="view"]',mobile)
  }
  await walk(t,'[data-act="trail-1"]',mobile)
  await wait(t,"/^5, 10 ·/.test(document.querySelector('#tip').textContent)")
  await wait(t,'samples.length>=60')
  assert.equal(await t.evaluate("localStorage.getItem('wob.world.v3.civ3.a')"),'kept')
  assert.equal(await t.evaluate("performance.getEntriesByType('resource').filter(r=>/^https?:/.test(r.name)).length"),0)
  const {times,sizes}=await t.evaluate('({times:samples,sizes:surfaces})')
  assert.ok(sizes.length&&sizes.every(([w,h])=>w<=720&&h<=432))
  if(!mobile)assert.ok(sizes.some(([w,h])=>w===720&&h===432))
  times.sort((a,b)=>a-b)
  const pct=n=>times[Math.ceil(n*times.length)-1]
  console.log('G_FRAMES',JSON.stringify({mobile,n:times.length,p50:pct(.5),p95:pct(.95),p99:pct(.99),max:pct(1),
    surfaces:[...new Set(sizes.map(s=>s.join('x')))]}))
  if(mobile){
    await t.invoke('Emulation.setDeviceMetricsOverride',{width:844,height:390,mobile:true,deviceScaleFactor:1})
    await wait(t,"document.querySelector('#map').width===560")
    await t.invoke('Emulation.setDeviceMetricsOverride',{width:390,height:844,mobile:true,deviceScaleFactor:1})
    await wait(t,"document.querySelector('#map').width===336")
  }
  assert.equal(await t.evaluate('document.documentElement.scrollWidth<=innerWidth'),true)
  await t.close()
}
const root=await mkdtemp(join(tmpdir(),'wob-standard-'))
try{
  await chrome(join(root,'camera'),async tab=>{for(const mobile of [false,true])await field(tab,mobile)})
  console.log('G_BROWSER PASS')
}finally{await rm(root,{recursive:true,force:true})}
