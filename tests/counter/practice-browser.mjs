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
 for(const name of ['Breathcaller','Emberheart'])await chrome(join(dir,name),async tab=>{
  const preload='window.confirm=()=>true;let frame,ms=0;window.requestAnimationFrame=f=>(frame=f,1);window.pump=()=>frame(ms+=100)'
  const t=await tab(pathToFileURL(resolve('Standard.html')).href,{selector:'#creator',preload,offline:true,mobile:name==='Emberheart'})
  await t.evaluate('pump();document.querySelector("#strict").click()')
  const {root}=await t.invoke('DOM.getDocument')
  const {nodeId}=await t.invoke('DOM.querySelector',{nodeId:root.nodeId,selector:'#import'})
  await t.invoke('DOM.setFileInputFiles',{nodeId,files:[resolve('practice',name+'.wob.json')]})
  for(let j=0;j<250;j++){
    if(await t.evaluate('document.querySelector("#title").hidden && document.querySelector("#saved").textContent.startsWith("Saved")'))break
    await wait(50)
  }
  assert(await t.evaluate('document.querySelector("#title").hidden'))
  const key=async key=>{for(const type of ['keyDown','keyUp'])await t.invoke('Input.dispatchKeyEvent',{type,key})}
  await key('ArrowRight')
  await t.evaluate('pump()')
  await key('1')
  assert(await t.evaluate('!!document.querySelector("dialog[open] [data-act=release]")'))
  await key('ArrowRight')
  await t.evaluate('document.querySelector("dialog[open] [data-act=release]").click();pump()')
  assert(await t.evaluate('!document.querySelector("dialog[open]")'))
  await writeFile('rune-images/'+name+'.png',Buffer.from((await t.invoke('Page.captureScreenshot',{format:'png'})).data,'base64'))
  console.log(name,'loaded offline, moved and submitted precision cast')
 })
}finally{await rm(dir,{recursive:true,force:true})}
