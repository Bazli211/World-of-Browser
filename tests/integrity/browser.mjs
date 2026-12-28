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
    const options={preload:'window.requestAnimationFrame=()=>1;',selector:'#panel',mobile,offline:true}
    // Initialize a clean Chrome profile separately from the fixture writer.
    await chrome(dir,async tab=>{
      const blank=await tab(url,options)
      assert.deepEqual(await blank.evaluate(read),[])
      await sleep(1500)
    })
    // An existing checkpoint must predate the repair process. Never inject on either read.
    await chrome(dir,async tab=>{
      const t=await tab(url,options)
      await t.evaluate('for(const [k,v] of '+JSON.stringify(entries)+')localStorage.setItem(k,v)')
      assert.deepEqual(new Map(await t.evaluate(read)),new Map(entries))
      // Publish the fixture in a fully loaded document. Verify both slots in a
      // second reader, then close both pages before the browser process.
      const observer=await tab(url,options)
      assert.deepEqual(new Map(await observer.evaluate(read)),new Map(entries))
      await t.close()
      await sleep(5500)
      await observer.close()
      await sleep(500)
    })
    let durable
    for(const restart of [false,true])await chrome(dir,async(tab,call)=>{
      const t=await tab(url,options)
      const {invoke,evaluate}=t
      const snapshot=async()=>new Map(await evaluate(read))
      const visible=await evaluate('document.getElementById("panel").innerText')
      const first=await snapshot()
      console.log('DISK_READ',JSON.stringify({mode,mobile,restart,keys:[...first.keys()],hashes:[...first.values()].map(sha)}))
      assert.equal(visible.includes('Recovered a valid save'),!legacy&&!restart,visible)
      console.log('COLD_SLOTS',JSON.stringify({mobile,mode,restart,
        records:[...first].map(([name,raw])=>[name,raw.length,sha(raw)])}))
      assert.ok(await evaluate('!!document.querySelector("[data-act=resume]")'),visible)
      if(!restart)assert.deepEqual(first,new Map(entries))
      else{
        assert.deepEqual(first,durable)
        if(legacy)assert.equal(first.get(rollbackKey),old)
      }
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
      await evaluate('navigator.locks?.request("wob.classic",()=>{})')
      const saved=await snapshot(),record=load(store(saved)),h=record.w.heroes[0]
      assert.deepEqual([h.reinforcement,h.ore],[3,5])
      if(!restart){
        assert.equal(saved.get(keys[side]),good)
        if(legacy){
          assert.equal(saved.get(rollbackKey),old)
          assert.equal(saved.get(keys[1-side]),newer)
        }
        // Time actual browser persistence, including localStorage readback. No networking.
        const ms=await evaluate('(async()=>{const ms=[];for(let i=0;i<31;i++){const t=performance.now();window.dispatchEvent(new Event("blur"));await navigator.locks?.request("wob.classic",()=>{});ms.push(performance.now()-t)}return ms})()')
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
      if(!restart){
        // Target.closeTarget acknowledges a request. Check the post-pagehide pair from
        // another title tab before closing Chrome, then require those exact bytes on disk.
        const observer=await tab(url,options)
        durable=new Map(await observer.evaluate(read))
        const final=load(store(durable))
        assert(final.rev>=record.rev+31&&!final.recovered)
        for(const key of slots)assert.deepEqual(decode(JSON.parse(durable.get(key)).world),record.w)
        await sleep(5500)
        await observer.close()
        await sleep(500)
        console.log('CLOSED_SLOTS',JSON.stringify({mobile,mode,rev:final.rev,rank:final.w.heroes[0].reinforcement}))
      }
    })
  }
}finally{await rm(root,{recursive:true,force:true})}
