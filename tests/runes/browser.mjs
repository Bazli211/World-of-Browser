// Launch the unmodified standalone file. Instrument the browser, not the engine.
import {chrome} from '../large/chrome.mjs'
import {encode,decode} from '../../src/persistence/codec.ts'
import {mkdtemp,rm,readdir,readFile,writeFile} from 'node:fs/promises'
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
async function wait(t,expr,timeout=25000){
  const until=Date.now()+timeout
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

import {mkdir} from 'node:fs/promises'
import {start} from './world.mjs'
import {once} from 'node:events'
import {Room} from '../../host/large/room.mjs'
import {serve} from '../../host/large/server.mjs'
const root=await mkdtemp(join(tmpdir(),'rune-'))
await mkdir('rune-images',{recursive:true})
async function capture(t,name){
 const {data}=await t.invoke('Page.captureScreenshot',{format:'png'})
 await writeFile('rune-images/'+name+'.png',Buffer.from(data,'base64'))
}
const act=k=>'[data-act="'+k+'"]'
const idle='document.querySelector("#title").hidden && document.querySelector("#saved").textContent.startsWith("Saved")'
const modal='document.querySelector("dialog").open'
async function upload(t,path){
 const {root}=await t.invoke('DOM.getDocument')
 const {nodeId}=await t.invoke('DOM.querySelector',{nodeId:root.nodeId,selector:'#import'})
 await t.invoke('DOM.setFileInputFiles',{nodeId,files:[path]})
 await wait(t,idle)
}
async function solo(tab,width){
 const mobile=width<500,origin=width===390||width===1360?1:0
 const t=await tab(url,{...opts,mobile})
 const click=id=>tap(t,id,mobile)
 await t.invoke('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile})
 await t.invoke('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
 if(mobile)await t.invoke('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
 await click('#strict')
 // The base button rule transitions over 120 ms. Sample the final computed colors.
 await wait(t,'getComputedStyle(document.querySelector("#strict")).backgroundColor==="rgb(138, 242, 196)"',2500)
 assert.equal(await t.evaluate('getComputedStyle(document.querySelector("#strict")).color'),'rgb(9, 28, 33)')
 await click(act('race'+origin))
 await t.evaluate('document.querySelector("#seed").value=21;document.querySelector("#size").value=128;answers.push(false)')
 const create='#creator button[type=submit]'
 await click(create)
 assert(!await t.evaluate('document.querySelector("#title").hidden'))
 await capture(t,'creator-'+width)
 await click(create)
 await wait(t,idle)
 assert.match(await t.evaluate('document.querySelector("#channel").innerText'),origin?/Blight 100/:/Mana 100/)
 await key(t,' ')
 for(let i=0;i<3;i++)await click('#zoom')
 await click('#burst')
 await wait(t,modal)
 await capture(t,'aim-'+width)
 await click('dialog [data-act=close]:last-child'.replace('dialog ','dialog .runeRow '))
 assert.match(await t.evaluate('document.querySelector("#channel").innerText'),/100\/100/)
 await key(t,'q')
 await wait(t,modal)
 await click(act('face1'))
 await click(act('release'))
 await wait(t,'!document.querySelector("#channel").innerText.includes("100/100")')
 await capture(t,'pixel-'+width)
 await click('#menuButton')
 await click(act('view'))
 await sleep(200)
 await capture(t,'ascii-'+width)
 await click('#skills')
 await wait(t,'document.querySelector(".fork")')
 await click(act('node:wob.runes:'+(origin?'brand':'focus')))
 await capture(t,'tree-'+width)
 assert(await t.evaluate('document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth+1'))
 if(width===1360){
   await t.evaluate('document.documentElement.style.zoom="200%"')
   await capture(t,'magnified')
   await t.evaluate('document.documentElement.style.zoom=""')
 }
 await click('dialog .x')
 await click('#legacy')
 await click(act('newhero'))
 await t.evaluate('const nameInput=document.querySelector("#heroName");nameInput.value="Sky";nameInput.dispatchEvent(new Event("input"))')
 await click(create)
 await wait(t,'document.querySelector("#name").textContent.includes("Sky")')
 await click('#legacy');await click(act('take1'))
 await wait(t,'document.querySelector("#name").textContent.includes("Rowan")')
 await click('#menuButton')
 await wait(t,idle)
 await capture(t,'restored-'+width)
 console.log('OFFLINE',width,await t.evaluate('document.querySelector("#channel").innerText'))
 await t.close()
}
async function training(profile){
 const w=start(),h=w.heroes[0]
 Object.assign(h,{ore:3,level:3,points:2})
 const path=join(root,'training.json')
 await writeFile(path,await encode(w))
 const dl=join(root,'download')
 await chrome(profile,async(tab,call)=>{
  await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dl})
  const t=await tab(url,opts)
  const click=id=>tap(t,act(id))
  await tap(t,'#strict')
  await upload(t,path)
  await key(t,'j')
  await click('do-forge:0')
  await tap(t,'dialog .x')
  await key(t,'k')
  for(const name of ['focus','turn']){
   const id='wob.runes:'+name
   await click('node:'+id)
   await click('do-learn:'+id)
  }
  await click('do-slot:0:wob.runes:turn')
  await tap(t,'dialog .x')
  await key(t,'1')
  await click('face1')
  await click('pivot1')
  await click('turnSide')
  await capture(t,'turn')
  await click('release')
  await wait(t,'document.querySelector("#channel").innerText.includes("75/100")')
  await key(t,'r')
  await sleep(400)
  await tap(t,'#menuButton')
  await wait(t,idle)
  await click('export')
  let file
  for(let i=0;i<120&&!file;i++){await sleep(50);file=(await readdir(dl).catch(()=>[])).find(f=>f.endsWith('.json'))}
  assert(file)
  const saved=(await decode(await readFile(join(dl,file),'utf8'))).heroes[0]
  assert.equal(saved.soul.seq,1);assert.equal(saved.reinforcement,1)
  assert.equal(saved.build.slots[0],'wob.runes:turn')
  console.log('IMPORTED AND EXPORTED',saved.soul)
 })
 await chrome(profile,async tab=>{
  const t=await tab(url,opts)
  await tap(t,'#strict');await tap(t,act('worlds'))
  await wait(t,'document.querySelector("[data-act^=world-]")')
  await tap(t,'[data-act^=world-]')
  await wait(t,idle)
  assert.match(await t.evaluate('document.querySelector("#hot0").innerText'),/Turn/)
  await key(t,'j')
  assert.match(await t.evaluate('document.querySelector("dialog").innerText'),/Reinforcement · 1\/3/)
  console.log('COLD RESTART PASS')
 })
}
async function shared(){
 const w=start(1,true),room=new Room(w,undefined,true),server=serve(room)
 server.listen(0,'127.0.0.1');await once(server,'listening')
 try{
  await chrome(join(root,'one'),async one=>chrome(join(root,'two'),async two=>{
   const url=i=>'http://127.0.0.1:'+server.address().port+'/#'+room.seats[i].token
   const a=await one(url(0)),b=await two(url(1),{mobile:true})
   for(const t of [a,b])await wait(t,"el('status').textContent==='Connected'")
   for(const [i,t] of [a,b].entries()){
     assert.match(await t.evaluate("el('stats').textContent"),/0 \/ 44 XP/)
     assert.match(await t.evaluate("el('seat').textContent"),i?/Friend · Mira/:/Host · Rowan/)
     assert(await t.evaluate("document.documentElement.scrollWidth<=innerWidth"))
     await capture(t,'first-hunt-'+i)
   }
   await tap(a,'#glyph')
   await b.invoke('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
   await tap(b,'#burst',true);await tap(b,act('face1'),true)
   await capture(b,'paired-aim')
   await tap(b,act('release'),true)
   for(let i=0;i<100&&!room.seats[1].head;i++)await sleep(50)
   assert.equal(room.seats[1].head?.cmd,'burst@1')
   for(let i=0;i<3;i++)assert(room.step(performance.now()))
   await wait(b,'el("channel").innerText.includes("80/100")')
   assert(await a.evaluate('ink.open'))
   assert.deepEqual([w.heroes[0].soul.seq,w.heroes[3].soul.seq],[0,1])
   await capture(a,'paired-tree')
   console.log('TWO PROFILES PASS')
  }))
 }finally{server.close();server.closeAllConnections()}
}
try{
 for(const width of [320,390,412,1360])await chrome(join(root,String(width)),tab=>solo(tab,width))
 await training(join(root,'training'))
 await shared()
 console.log('RUNESCRIPT BROWSER PASS')
}finally{await rm(root,{recursive:true,force:true})}
