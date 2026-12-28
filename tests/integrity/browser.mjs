// Fresh offline profile for each control. Persist real file-origin slots between Chrome processes.
import {chrome} from '../large/chrome.mjs'
import {mkdtemp,mkdir,readdir,readFile,writeFile,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {slots,paidSlots,rollbackKey,decode,load} from '../../src/storage.ts'
import {paid,prior,scenarios,packet,store} from './examples.mjs'
import {sha} from '../forge/control.mjs'
const root=await mkdtemp(join(tmpdir(),'wob-integrity-')),url=pathToFileURL(resolve('index.html')).href
async function until(f,label){
  const end=Date.now()+12000
  do{const result=await f();if(result)return result;await sleep(50)}while(Date.now()<end)
  throw Error('Timed out waiting for '+label)
}
try{
  const old=await paid(prior),current=await paid('.')
  const valid=join(root,'valid.json'),invalid=join(root,'repeated.json')
  await writeFile(valid,JSON.stringify(JSON.parse(old),null,2))
  await writeFile(invalid,current.replace('"reinforcement":3','"reinforcement":3,"reinforcement":0'))
  for(const mobile of [false,true])for(const mode of ['clean upgrade','inner','outer']){
    const legacy=mode==='clean upgrade',keys=legacy?paidSlots:slots,side=Number(mobile)
    const dir=join(root,mode+side),downloads=dir+'-files'
    await mkdir(downloads)
    const good=packet(8,legacy?old:current)
    const newer=legacy?packet(9,old):scenarios(current).find(a=>a[0]===(mode==='inner'?'down':'wrapper escape'))[2]
    const entries=[[keys[side],good],[keys[1-side],newer]]
    const read='Object.entries(localStorage).filter(([k])=>k.startsWith("wob.world."))'
    for(const restart of [false,true])await chrome(dir,async(tab,call)=>{
      const preload='window.requestAnimationFrame=()=>1;'+(restart?'':'for(const [k,v] of '+JSON.stringify(entries)+')localStorage.setItem(k,v)')
      const t=await tab(url,{preload,selector:'#panel',mobile,offline:true})
      const {invoke,evaluate}=t
      const snapshot=async()=>new Map(await evaluate(read))
      const visible=await evaluate('document.getElementById("panel").innerText')
      assert.equal(visible.includes('Recovered a valid save'),!legacy&&!restart)
      const first=await snapshot()
      if(!restart)assert.deepEqual(first,new Map(entries))
      else if(legacy)assert.equal(first.get(rollbackKey),old)
      const click=act=>evaluate('document.querySelector(\'[data-act="'+act+'"]\').click()')
      if(!restart){
        const {root:doc}=await invoke('DOM.getDocument')
        const {nodeId}=await invoke('DOM.querySelector',{nodeId:doc.nodeId,selector:'#import'})
        for(const path of [invalid,valid]){
          await invoke('DOM.setFileInputFiles',{nodeId,files:[path]})
          const text=path===invalid?'repeated save field':'Use imported world'
          await until(()=>evaluate('document.querySelector("#modal[open]")?.innerText.includes('+JSON.stringify(text)+')'),text)
          assert.equal(await evaluate('!!document.querySelector("#modal [data-act=confirmImport]")'),path===valid)
          await click('close')
          assert.deepEqual(await snapshot(),first)
        }
      }
      await click('resume')
      const saved=await snapshot(),record=load(store(saved)),h=record.w.heroes[0]
      assert.deepEqual([h.reinforcement,h.ore],[3,5])
      if(!restart){
        assert.equal(saved.get(keys[side]),good)
        if(legacy){
          assert.equal(saved.get(rollbackKey),old)
          assert.equal(saved.get(keys[1-side]),newer)
        }
        // Time actual browser persistence, including localStorage readback. No networking.
        const ms=await evaluate('Array.from({length:31},()=>{const t=performance.now();window.dispatchEvent(new Event("blur"));return performance.now()-t})')
        const cold=ms.shift()
        ms.sort((a,b)=>a-b)
        const fresh=load(store(await snapshot()))
        assert.equal(fresh.rev,record.rev+31)
        console.log('BROWSER_SAVE',JSON.stringify({mobile,mode,cold,n:ms.length,p50:ms[14],p95:ms[28],max:ms.at(-1)}))
      }else{
        await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads})
        await click('menu');await click('export')
        const name=await until(async()=>(await readdir(downloads)).find(n=>n.endsWith('.wob.json')),'world file')
        const file=await readFile(join(downloads,name),'utf8')
        assert.deepEqual(decode(file),record.w)
        console.log('RESTORED',JSON.stringify({mobile,mode,rank:h.reinforcement,ore:h.ore,rev:record.rev,hash:sha(file)}))
      }
      await t.close()
    })
  }
}finally{await rm(root,{recursive:true,force:true})}
