// Use the shipping import path and key handlers from disposable offline profiles.
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {chrome} from '../large/chrome.mjs'
import assert from 'node:assert/strict'
const dir=await mkdtemp(join(tmpdir(),'spar-'))
try{
 for(const name of ['Breathcaller','Emberheart'])for(const reopen of [false,true])await chrome(join(dir,name),async tab=>{
  const preload='window.confirm=()=>true;let frame,ms=0;performance.now=()=>ms;window.requestAnimationFrame=f=>(frame=f,1);window.pump=()=>frame(ms+=100)'
  const t=await tab(pathToFileURL(resolve('Standard.html')).href,{selector:'#creator',preload,offline:true,mobile:name==='Emberheart'})
  await t.evaluate('pump();document.querySelector("#strict").click()')
  const until=async expr=>{
    for(let i=0;i<500;i++){if(await t.evaluate('!!('+expr+')'))return;await wait(50)}
    throw Error('Timeout '+expr+' · '+await t.evaluate('document.body.innerText.slice(-640)'))
  }
  const ready='dialog[open] [data-act=ready]'
  if(reopen){
    await t.evaluate('document.querySelector("[data-act=worlds]").click()')
    await until('document.querySelector("[data-act^=world-]")')
    await t.evaluate('document.querySelector("[data-act^=world-]").click()')
    await until('document.querySelector("'+ready+'")?.textContent==="Resume fight"')
    assert.match(await t.evaluate('document.querySelector("#channel").textContent'),/in 2 ticks/)
    await t.evaluate('for(let i=0;i<100;i++)pump()')
    assert.match(await t.evaluate('document.querySelector("#channel").textContent'),/in 2 ticks/)
    await t.evaluate('document.querySelector("dialog [data-act=home]").click()')
    await until('!document.querySelector("#title").hidden')
    console.log(name,'restart, suspended cast and safe exit')
    return
  }
  const {root}=await t.invoke('DOM.getDocument')
  const {nodeId}=await t.invoke('DOM.querySelector',{nodeId:root.nodeId,selector:'#import'})
  await t.invoke('DOM.setFileInputFiles',{nodeId,files:[resolve('practice',name+'.wob.json')]})
  for(let j=0;j<250;j++){
    if(await t.evaluate('document.querySelector("#title").hidden && document.querySelector("#saved").textContent.startsWith("Saved")'))break
    await wait(50)
  }
  assert(await t.evaluate('document.querySelector("#title").hidden'))
  const key=async key=>{for(const type of ['keyDown','keyUp'])await t.invoke('Input.dispatchKeyEvent',{type,key})}
  await until('document.querySelector("'+ready+'")')
  assert.equal(await t.evaluate('document.activeElement.dataset.act'),'ready')
  assert(!await t.evaluate('document.querySelector("dialog .x")'))
  await key('Escape')
  await t.evaluate('for(let i=0;i<100;i++)pump()')
  assert.equal(await t.evaluate('document.querySelector("'+ready+'")?.textContent'),'Ready')
  assert.equal(await t.evaluate('document.querySelector("#notice").textContent'),'')
  await writeFile('rune-images/'+name+'-welcome.png',Buffer.from((await t.invoke('Page.captureScreenshot',{format:'png'})).data,'base64'))
  if(name==='Emberheart'){
    const point=await t.evaluate('(()=>{const e=document.activeElement;e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()')
    await t.invoke('Emulation.setTouchEmulationEnabled',{enabled:true})
    await t.invoke('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
    await t.invoke('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }else for(const type of ['keyDown','keyUp'])await t.invoke('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:type==='keyDown'?'\r':''})
  await until('!document.querySelector("dialog[open]")')
  await key('ArrowRight')
  await t.evaluate('pump()')
  await key('1')
  assert(await t.evaluate('!!document.querySelector("dialog[open] [data-act=release]")'))
  await key('ArrowRight')
  await t.evaluate('document.querySelector("dialog[open] [data-act=release]").click();pump()')
  assert(await t.evaluate('!document.querySelector("dialog[open]")'))
  await writeFile('rune-images/'+name+'.png',Buffer.from((await t.invoke('Page.captureScreenshot',{format:'png'})).data,'base64'))
  await t.evaluate('document.querySelector("#menuButton").click()')
  await until('document.querySelector("#saved").textContent==="Saved · 2"')
  console.log(name,'loaded offline, moved and submitted precision cast')
 })
}finally{await rm(dir,{recursive:true,force:true})}
