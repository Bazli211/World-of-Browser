// Upgrade and roll back using the actual standalone files in one offline profile.
// Only the initial file picker, confirmations and animation clock are automated.
import {chrome} from '../large/chrome.mjs'
import {copyFile,mkdtemp,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
const root=await mkdtemp(join(tmpdir(),'forge-'))
const preload="window.confirm=()=>true;window.requestAnimationFrame=()=>1"
try{
  for(const [file,mobile] of [['index.html',false],['Standard.html',true]]){
    const path=join(root,file)
    let original
    for(const phase of ['seed','upgrade','resume','rollback']){
      await copyFile(phase==='seed'||phase==='rollback'?join('.accepted',file):file,path)
      await chrome(path+'.profile',async tab=>{
        const t=await tab(pathToFileURL(path).href,{preload,mobile,offline:true,selector:'#panel'})
        const {invoke,evaluate}=t
        if(mobile)await invoke('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
        const wait=async condition=>{
          const end=Date.now()+18000
          while(Date.now()<end){if(await evaluate('!!('+condition+')'))return;await sleep(60)}
          throw Error(phase+' '+condition+' '+await evaluate('document.body.innerText.slice(-600)'))
        }
        const hit=async selector=>{
          const query='document.querySelector('+JSON.stringify(selector)+')'
          await wait(query)
          const p=await evaluate('(()=>{const a='+query+';a.scrollIntoView({block:"center",behavior:"instant"});const r=a.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()')
          if(mobile){
            await invoke('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]})
            await invoke('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
          }else for(const type of ['mousePressed','mouseReleased'])await invoke('Input.dispatchMouseEvent',{type,...p,button:'left',clickCount:1})
          await sleep(180)
        }
        if(phase==='seed'){
          const {root:doc}=await invoke('DOM.getDocument')
          const {nodeId}=await invoke('DOM.querySelector',{nodeId:doc.nodeId,selector:'#import'})
          await invoke('DOM.setFileInputFiles',{nodeId,files:[resolve('before',mobile?'seats-1.json':'rank-1.json')]})
          if(!mobile)await hit('[data-act=confirmImport]')
        }else if(mobile){
          await hit('[data-act=worlds]')
          // World IDs are random. Verify both copies and reopen each by ID.
          await wait(`document.querySelectorAll('[data-act^="world-"]').length===`+ (phase==='upgrade'?1:2))
          const ids=await evaluate(`Array.from(document.querySelectorAll('[data-act^="world-"]'),b=>b.dataset.act)`)
          if(phase==='upgrade'){
            original=ids[0]
            assert.match(await evaluate(`document.querySelector('[data-act^="world-"]').innerText`),/Pre-upgrade original/)
          }
          assert(ids.includes(original))
          const id=phase==='resume'?ids.find(x=>x!==original):original
          await hit('[data-act="'+id+'"]')
        }else await hit('[data-act=resume]')
        await wait('document.querySelector("#title").hidden')
        const saved='document.querySelector("#saved").textContent.startsWith("Saved")'
        await wait(saved)
        await hit('#journal')
        const panel='document.querySelector("#modal").innerText'
        await wait('document.querySelector("#modal").open')
        if(phase==='upgrade'){
          assert.match(await evaluate(panel),/5 → 2 remaining/)
          await hit('[data-act=steel]')
          assert.match(await evaluate(panel),/Show blade/)
          const selector='[data-act="do-forge:1"]'
          if(mobile)await hit(selector)
          else{
            await evaluate('document.querySelector(\'[data-act="do-forge:1"]\').focus()')
            for(const type of ['keyDown','keyUp'])await invoke('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:type==='keyDown'?'\r':''})
          }
          await wait(panel+'.includes("Need 1 more ore")')
          await wait(saved)
          assert(await evaluate('document.querySelector("#modal").scrollWidth<=document.querySelector("#modal").clientWidth+1'))
          const {data}=await invoke('Page.captureScreenshot',{format:'jpeg',quality:76})
          for(const [i,part] of data.match(/.{1,2400}/g).entries())console.log('FORGE_CAPTURE',file,i,part)
        }
        const current=phase==='upgrade'||phase==='resume'
        assert.match(await evaluate(panel),current?/Reinforcement · 2\/3/:/Weapon · 1\/3/)
        assert.match(await evaluate(panel),current?/2 ore/:/5 ore/)
        console.log('FORGE_BROWSER',file,phase,current?2:1)
        await t.close()
      })
    }
  }
}finally{await rm(root,{recursive:true,force:true})}
